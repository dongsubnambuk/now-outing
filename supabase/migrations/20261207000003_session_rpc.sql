-- T05 세션 RPC: 생성, 초대 발급, 참여(재입장 멱등), 이탈, 취소, snapshot.
-- 기준: docs/06 'RLS/트랜잭션', docs/07 엔드포인트·상태, docs/09 보안. 결정: ADR-024.
-- 모든 쓰기는 여기서만 한다. SECURITY DEFINER + search_path 고정 + 함수마다 auth.uid() 확인.
-- 세션 상태를 바꾸는 작업은 세션 행을 잠그고(FOR UPDATE) 데이터 변경·버전 증가·이벤트를 한 트랜잭션에 쓴다.
-- 오류는 SQLSTATE 'PTxxx'(PostgREST가 HTTP 상태로 바꾼다) + message = docs/07 오류 코드.
-- private.fail은 예외를 던지므로 VOLATILE이다. 이를 부르는 함수에는 STABLE/IMMUTABLE을 붙이지 않는다(plpgsql_check).

-- 내부 도우미 ---------------------------------------------------------------

create function private.fail(p_code text, p_detail text default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_state text := case p_code
    when 'INVALID_INPUT' then 'PT422'
    when 'UNAUTHENTICATED' then 'PT401'
    when 'FORBIDDEN' then 'PT403'
    when 'NOT_FOUND' then 'PT404'
    when 'VERSION_CONFLICT' then 'PT409'
    when 'SESSION_FULL' then 'PT409'
    when 'INVALID_STATE' then 'PT409'
    when 'INVITE_EXPIRED' then 'PT410'
    when 'RATE_LIMITED' then 'PT429'
  end;
begin
  if v_state is null then
    raise exception 'unknown api error code %', p_code;
  end if;
  raise exception using errcode = v_state, message = p_code, detail = coalesce(p_detail, '');
end;
$$;

create function private.require_uid()
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform private.fail('UNAUTHENTICATED');
  end if;
  return v_uid;
end;
$$;

-- 표시 이름: 앞뒤 공백 제거, 1~20자, 제어 문자 금지
create function private.clean_nickname(p_nickname text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_nickname, ''));
begin
  if char_length(v) not between 1 and 20 or v ~ '[[:cntrl:]]' then
    perform private.fail('INVALID_INPUT', 'nickname');
  end if;
  return v;
end;
$$;

-- 프로필을 만들고 행을 잠근다(같은 사용자의 동시 요청을 줄 세운다)
create function private.lock_profile(p_uid uuid, p_nickname text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.profiles (id, nickname) values (p_uid, p_nickname)
  on conflict (id) do nothing;
  perform 1 from public.profiles where id = p_uid for update;
  update public.profiles set nickname = p_nickname, updated_at = now()
  where id = p_uid and nickname is distinct from p_nickname;
end;
$$;

-- 만료 시각이 지났으면 저장된 상태와 관계없이 EXPIRED로 본다(만료 표시 작업은 후속)
create function private.effective_status(p_status text, p_expires_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_status in ('COMPLETED', 'CANCELLED', 'EXPIRED') then p_status
    when now() >= p_expires_at then 'EXPIRED'
    else p_status
  end;
$$;

create function private.iso_utc(p_ts timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

-- 버전을 1 올리고 같은 트랜잭션에 이벤트를 남긴다. 호출 전에 세션 행을 잠가야 한다.
create function private.append_event(p_session_id uuid, p_actor uuid, p_type text, p_payload jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_version bigint;
begin
  update public.outing_sessions
  set version = version + 1, updated_at = now()
  where id = p_session_id
  returning version into v_version;

  insert into public.outing_events (session_id, version, actor_id, event_type, payload)
  values (p_session_id, v_version, p_actor, p_type, p_payload);
  return v_version;
end;
$$;

create function private.point(p_lat double precision, p_lng double precision)
returns extensions.geography
language plpgsql
set search_path = ''
as $$
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    perform private.fail('INVALID_INPUT', 'coordinate');
  end if;
  return extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
end;
$$;

-- 공개 RPC ----------------------------------------------------------------

-- 외출방 생성. 방장이 첫 참여자가 된다. 같은 멱등 키 재전송은 처음 응답을 돌려준다.
create function public.create_session(
  p_origin_lat double precision,
  p_origin_lng double precision,
  p_finish_type text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_transport_mode text,
  p_max_members integer,
  p_nickname text,
  p_idempotency_key text,
  p_destination_lat double precision default null,
  p_destination_lng double precision default null,
  p_budget_per_person integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_nickname text := private.clean_nickname(p_nickname);
  v_hash bytea;
  v_existing public.idempotency_keys;
  v_session_id uuid;
  v_response jsonb;
begin
  if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$' then
    perform private.fail('INVALID_INPUT', 'idempotency_key');
  end if;

  perform private.lock_profile(v_uid, v_nickname);

  v_hash := sha256(convert_to(jsonb_build_array(
    p_origin_lat, p_origin_lng, p_finish_type, p_starts_at, p_ends_at, p_transport_mode,
    p_max_members, v_nickname, p_destination_lat, p_destination_lng, p_budget_per_person
  )::text, 'UTF8'));

  select * into v_existing from public.idempotency_keys
  where user_id = v_uid and scope = 'create_session' and key = p_idempotency_key;
  if found then
    if v_existing.request_hash <> v_hash then
      perform private.fail('INVALID_INPUT', 'idempotency_key_reused');
    end if;
    return v_existing.response;
  end if;

  -- 생성 남용 방지(잠정): 1시간 10개
  if (select count(*) from public.outing_sessions
      where owner_id = v_uid and created_at > now() - interval '1 hour') >= 10 then
    perform private.fail('RATE_LIMITED', 'create_session');
  end if;

  if p_finish_type is null or p_finish_type not in ('RETURN_TO_ORIGIN', 'FIXED', 'ANYWHERE') then
    perform private.fail('INVALID_INPUT', 'finish_type');
  end if;
  if (p_finish_type = 'FIXED') <> (p_destination_lat is not null or p_destination_lng is not null) then
    -- 도착지는 FIXED일 때만 받는다(쓰지 않는 위치를 저장하지 않는다)
    perform private.fail('INVALID_INPUT', 'destination');
  end if;
  if p_transport_mode is null or p_transport_mode not in ('WALK', 'CAR', 'TRANSIT') then
    perform private.fail('INVALID_INPUT', 'transport_mode');
  end if;
  if p_max_members is null or p_max_members not between 1 and 6 then
    perform private.fail('INVALID_INPUT', 'max_members');
  end if;
  if p_budget_per_person is not null and p_budget_per_person < 0 then
    perform private.fail('INVALID_INPUT', 'budget_per_person');
  end if;
  -- 한 번의 외출: 종료가 시작보다 뒤, 아직 끝나지 않음, 길이 24시간 이하(잠정)
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
     or p_ends_at <= now() or p_ends_at - p_starts_at > interval '24 hours' then
    perform private.fail('INVALID_INPUT', 'time_window');
  end if;

  insert into public.outing_sessions (
    owner_id, origin, destination, finish_type, starts_at, ends_at, transport_mode,
    max_members, budget_per_person, expires_at
  ) values (
    v_uid,
    private.point(p_origin_lat, p_origin_lng),
    case when p_finish_type = 'FIXED' then private.point(p_destination_lat, p_destination_lng) end,
    p_finish_type, p_starts_at, p_ends_at, p_transport_mode,
    p_max_members, p_budget_per_person, p_ends_at + interval '24 hours'
  ) returning id into v_session_id;

  insert into public.session_members (session_id, user_id, role, nickname)
  values (v_session_id, v_uid, 'OWNER', v_nickname);

  v_response := jsonb_build_object('sessionId', v_session_id, 'version', 0);
  insert into public.idempotency_keys (user_id, scope, key, request_hash, response)
  values (v_uid, 'create_session', p_idempotency_key, v_hash, v_response);
  return v_response;
end;
$$;

-- 초대 링크 발급(방장). 원문 토큰은 이 응답에서 한 번만 준다.
create function public.create_invite(p_session_id uuid, p_expires_in_seconds integer default 86400)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_session public.outing_sessions;
  v_role text;
  v_token text;
  v_expires timestamptz;
begin
  if p_expires_in_seconds is null or p_expires_in_seconds not between 300 and 604800 then
    perform private.fail('INVALID_INPUT', 'expires_in_seconds');
  end if;

  select * into v_session from public.outing_sessions where id = p_session_id for update;
  select role into v_role from public.session_members
  where session_id = p_session_id and user_id = v_uid and status in ('JOINED', 'READY');
  if v_session.id is null or v_role is null then
    perform private.fail('NOT_FOUND');
  end if;
  if v_role <> 'OWNER' then
    perform private.fail('FORBIDDEN');
  end if;
  if private.effective_status(v_session.status, v_session.expires_at) not in ('CREATED', 'WAITING', 'SELECTING')
     or v_session.max_members = 1 then
    perform private.fail('INVALID_STATE');
  end if;
  if (select count(*) from public.session_invites
      where session_id = p_session_id and revoked_at is null and expires_at > now()) >= 10 then
    perform private.fail('RATE_LIMITED', 'create_invite');
  end if;

  -- 256비트 난수, base64url(패딩 없음) 43자
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  v_expires := least(now() + make_interval(secs => p_expires_in_seconds), v_session.expires_at);

  insert into public.session_invites (session_id, token_hash, expires_at, created_by)
  values (p_session_id, sha256(convert_to(v_token, 'UTF8')), v_expires, v_uid);

  return jsonb_build_object('token', v_token, 'expiresAt', private.iso_utc(v_expires));
end;
$$;

-- 초대 수락. 이미 활성 참여자면 버전을 올리지 않고 그대로 돌려준다(재입장 멱등).
create function public.join_session(p_token text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_nickname text := private.clean_nickname(p_nickname);
  v_invite public.session_invites;
  v_session public.outing_sessions;
  v_member public.session_members;
  v_active integer;
  v_version bigint;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    perform private.fail('NOT_FOUND');
  end if;
  select * into v_invite from public.session_invites
  where token_hash = sha256(convert_to(p_token, 'UTF8'));
  if not found then
    perform private.fail('NOT_FOUND');
  end if;

  perform private.lock_profile(v_uid, v_nickname);
  select * into v_session from public.outing_sessions where id = v_invite.session_id for update;

  select * into v_member from public.session_members
  where session_id = v_session.id and user_id = v_uid;
  if found and v_member.status in ('JOINED', 'READY') then
    return jsonb_build_object(
      'sessionId', v_session.id, 'memberId', v_member.id, 'version', v_session.version, 'rejoined', true
    );
  end if;

  if v_invite.revoked_at is not null or v_invite.expires_at <= now() then
    perform private.fail('INVITE_EXPIRED');
  end if;
  -- 신규 입장은 계획 확정 전까지만
  if private.effective_status(v_session.status, v_session.expires_at) not in ('CREATED', 'WAITING', 'SELECTING') then
    perform private.fail('INVALID_STATE');
  end if;

  select count(*) into v_active from public.session_members
  where session_id = v_session.id and status in ('JOINED', 'READY');
  if v_active >= v_session.max_members then
    perform private.fail('SESSION_FULL');
  end if;

  if v_member.id is null then
    insert into public.session_members (session_id, user_id, role, nickname)
    values (v_session.id, v_uid, 'MEMBER', v_nickname)
    returning * into v_member;
  else
    -- 나갔던 사람이 다시 들어온다
    update public.session_members
    set status = 'JOINED', nickname = v_nickname, joined_at = now(), left_at = null, updated_at = now()
    where id = v_member.id
    returning * into v_member;
  end if;

  if v_session.status = 'CREATED' then
    update public.outing_sessions set status = 'WAITING' where id = v_session.id;
  end if;

  v_version := private.append_event(
    v_session.id, v_uid, 'MEMBER_JOINED', jsonb_build_object('memberId', v_member.id, 'status', 'JOINED')
  );
  return jsonb_build_object('sessionId', v_session.id, 'memberId', v_member.id, 'version', v_version, 'rejoined', false);
end;
$$;

-- 참여자 이탈. 방장은 이탈 대신 취소한다(docs/07 출시 초기 정책).
create function public.leave_session(p_session_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_session public.outing_sessions;
  v_member public.session_members;
  v_version bigint;
begin
  select * into v_session from public.outing_sessions where id = p_session_id for update;
  select * into v_member from public.session_members
  where session_id = p_session_id and user_id = v_uid and status in ('JOINED', 'READY');
  if v_session.id is null or v_member.id is null then
    perform private.fail('NOT_FOUND');
  end if;
  if p_expected_version is distinct from v_session.version then
    perform private.fail('VERSION_CONFLICT');
  end if;
  if v_member.role = 'OWNER'
     or private.effective_status(v_session.status, v_session.expires_at) in ('COMPLETED', 'CANCELLED', 'EXPIRED') then
    perform private.fail('INVALID_STATE');
  end if;

  update public.session_members
  set status = 'LEFT', left_at = now(), updated_at = now()
  where id = v_member.id;

  v_version := private.append_event(
    p_session_id, v_uid, 'MEMBER_LEFT', jsonb_build_object('memberId', v_member.id, 'status', 'LEFT')
  );
  return jsonb_build_object('sessionId', p_session_id, 'version', v_version);
end;
$$;

-- 외출 취소(방장). 남은 초대를 모두 철회한다.
create function public.cancel_session(p_session_id uuid, p_expected_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_session public.outing_sessions;
  v_role text;
  v_version bigint;
begin
  select * into v_session from public.outing_sessions where id = p_session_id for update;
  select role into v_role from public.session_members
  where session_id = p_session_id and user_id = v_uid and status in ('JOINED', 'READY');
  if v_session.id is null or v_role is null then
    perform private.fail('NOT_FOUND');
  end if;
  if v_role <> 'OWNER' then
    perform private.fail('FORBIDDEN');
  end if;
  if p_expected_version is distinct from v_session.version then
    perform private.fail('VERSION_CONFLICT');
  end if;
  if private.effective_status(v_session.status, v_session.expires_at) in ('COMPLETED', 'CANCELLED', 'EXPIRED') then
    perform private.fail('INVALID_STATE');
  end if;

  update public.outing_sessions set status = 'CANCELLED' where id = p_session_id;
  update public.session_invites set revoked_at = now()
  where session_id = p_session_id and revoked_at is null;

  v_version := private.append_event(
    p_session_id, v_uid, 'SESSION_CANCELLED', jsonb_build_object('state', 'CANCELLED')
  );
  return jsonb_build_object('sessionId', p_session_id, 'version', v_version);
end;
$$;

-- 세션 snapshot(활성 참여자). 다른 참여자의 auth 사용자 ID는 싣지 않는다.
create function public.get_session_snapshot(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_session public.outing_sessions;
  v_me public.session_members;
begin
  select * into v_session from public.outing_sessions where id = p_session_id;
  select * into v_me from public.session_members
  where session_id = p_session_id and user_id = v_uid and status in ('JOINED', 'READY');
  if v_session.id is null or v_me.id is null then
    perform private.fail('NOT_FOUND');
  end if;

  return jsonb_build_object(
    'sessionId', v_session.id,
    'state', private.effective_status(v_session.status, v_session.expires_at),
    'version', v_session.version,
    'origin', jsonb_build_object(
      'latitude', extensions.st_y(v_session.origin::extensions.geometry),
      'longitude', extensions.st_x(v_session.origin::extensions.geometry)
    ),
    'destination', case when v_session.destination is null then null else jsonb_build_object(
      'latitude', extensions.st_y(v_session.destination::extensions.geometry),
      'longitude', extensions.st_x(v_session.destination::extensions.geometry)
    ) end,
    'finishType', v_session.finish_type,
    'startsAt', private.iso_utc(v_session.starts_at),
    'endsAt', private.iso_utc(v_session.ends_at),
    'transportMode', v_session.transport_mode,
    'maxMembers', v_session.max_members,
    'budgetPerPerson', v_session.budget_per_person,
    'expiresAt', private.iso_utc(v_session.expires_at),
    'me', jsonb_build_object('memberId', v_me.id, 'role', v_me.role, 'status', v_me.status),
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'memberId', m.id, 'nickname', m.nickname, 'role', m.role, 'status', m.status
      ) order by m.joined_at, m.id), '[]'::jsonb)
      from public.session_members m
      where m.session_id = p_session_id and m.status in ('JOINED', 'READY')
    )
  );
end;
$$;

-- 실행 권한: 내부 도우미는 아무도, 공개 RPC는 로그인 사용자(익명 포함)만
revoke all on function
  private.fail(text, text),
  private.require_uid(),
  private.clean_nickname(text),
  private.lock_profile(uuid, text),
  private.effective_status(text, timestamptz),
  private.iso_utc(timestamptz),
  private.append_event(uuid, uuid, text, jsonb),
  private.point(double precision, double precision)
from public, anon, authenticated;

revoke all on function
  public.create_session(double precision, double precision, text, timestamptz, timestamptz, text, integer, text, text, double precision, double precision, integer),
  public.create_invite(uuid, integer),
  public.join_session(text, text),
  public.leave_session(uuid, bigint),
  public.cancel_session(uuid, bigint),
  public.get_session_snapshot(uuid)
from public, anon;

grant execute on function
  public.create_session(double precision, double precision, text, timestamptz, timestamptz, text, integer, text, text, double precision, double precision, integer),
  public.create_invite(uuid, integer),
  public.join_session(text, text),
  public.leave_session(uuid, bigint),
  public.cancel_session(uuid, bigint),
  public.get_session_snapshot(uuid)
to authenticated;
