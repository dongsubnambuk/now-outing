-- T08 초대 미리보기·내 외출방 목록.
-- 기준: docs/02 '/join/$token'(만료/가득 참/유효하지 않음/재입장 구분), docs/09(토큰·위치 비노출). 결정: ADR-030.
-- 참여(join_session)는 이름을 받아 바로 들어가므로, 들어가기 전에 링크 상태를 보여 줄 읽기 전용 함수를 따로 둔다.
-- 미리보기는 위치(출발지·도착지)와 참여자 이름 목록을 주지 않는다. 방장 이름·시간·인원만 준다.

-- 초대 링크 상태. 없는 토큰은 join_session과 같이 NOT_FOUND로 실패한다(토큰 존재 여부 외에 아무것도 알리지 않는다).
-- status
--   MEMBER  : 이미 이 외출방 참여자. sessionId를 준다(재입장. 이름을 다시 묻지 않는다)
--   CLOSED  : 끝났거나 취소됐거나 만료된 외출
--   EXPIRED : 초대 링크가 만료되거나 철회됨(외출은 진행 중)
--   STARTED : 코스를 정해 새 참여를 받지 않음
--   FULL    : 정원이 참
--   OPEN    : 참여할 수 있음
create function public.preview_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_invite public.session_invites;
  v_session public.outing_sessions;
  v_state text;
  v_active integer;
  v_owner text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    perform private.fail('NOT_FOUND');
  end if;
  select * into v_invite from public.session_invites
  where token_hash = sha256(convert_to(p_token, 'UTF8'));
  if not found then
    perform private.fail('NOT_FOUND');
  end if;
  select * into v_session from public.outing_sessions where id = v_invite.session_id;

  if exists (
    select 1 from public.session_members
    where session_id = v_session.id and user_id = v_uid and status in ('JOINED', 'READY')
  ) then
    return jsonb_build_object('status', 'MEMBER', 'sessionId', v_session.id);
  end if;

  v_state := private.effective_status(v_session.status, v_session.expires_at);
  if v_state in ('COMPLETED', 'CANCELLED', 'EXPIRED') then
    return jsonb_build_object('status', 'CLOSED');
  end if;
  if v_invite.revoked_at is not null or v_invite.expires_at <= now() then
    return jsonb_build_object('status', 'EXPIRED');
  end if;
  if v_state not in ('CREATED', 'WAITING', 'SELECTING') then
    return jsonb_build_object('status', 'STARTED');
  end if;

  select count(*) into v_active from public.session_members
  where session_id = v_session.id and status in ('JOINED', 'READY');
  if v_active >= v_session.max_members then
    return jsonb_build_object('status', 'FULL', 'memberCount', v_active, 'maxMembers', v_session.max_members);
  end if;

  select nickname into v_owner from public.session_members
  where session_id = v_session.id and role = 'OWNER' and status <> 'LEFT';
  return jsonb_build_object(
    'status', 'OPEN',
    'ownerNickname', v_owner,
    'startsAt', private.iso_utc(v_session.starts_at),
    'endsAt', private.iso_utc(v_session.ends_at),
    'memberCount', v_active,
    'maxMembers', v_session.max_members,
    'inviteExpiresAt', private.iso_utc(v_invite.expires_at)
  );
end;
$$;

-- 내가 참여 중인 진행 중 외출방(재입장용). 끝났거나 취소·만료된 방은 빼고 끝나는 시각이 가까운 순, 최대 10개.
create function public.list_my_sessions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  return jsonb_build_object('items', (
    select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t."endsAt", t."sessionId"), '[]'::jsonb)
    from (
      select
        s.id as "sessionId",
        private.effective_status(s.status, s.expires_at) as "state",
        me.role as "role",
        private.iso_utc(s.starts_at) as "startsAt",
        private.iso_utc(s.ends_at) as "endsAt",
        (select count(*)::integer from public.session_members m
          where m.session_id = s.id and m.status in ('JOINED', 'READY')) as "memberCount",
        s.max_members::integer as "maxMembers"
      from public.session_members me
      join public.outing_sessions s on s.id = me.session_id
      where me.user_id = v_uid
        and me.status in ('JOINED', 'READY')
        and private.effective_status(s.status, s.expires_at) not in ('COMPLETED', 'CANCELLED', 'EXPIRED')
      order by s.ends_at, s.id
      limit 10
    ) t
  ));
end;
$$;

revoke all on function public.preview_invite(text), public.list_my_sessions() from public, anon;
grant execute on function public.preview_invite(text), public.list_my_sessions() to authenticated;
