-- T05 권한: RLS 정책과 컬럼 단위 grant. 기준: docs/06 'RLS/트랜잭션'.
-- 원칙
-- 1) 클라이언트(anon·authenticated)는 테이블에 직접 쓰지 못한다. 쓰기는 public RPC(SECURITY DEFINER)만.
-- 2) 읽기는 활성 참여자(JOINED·READY)만. LEFT가 되면 즉시 못 읽는다.
-- 3) 다른 참여자의 auth 사용자 ID(user_id·actor_id)는 컬럼 grant에서 뺀다.
-- 4) 초대 해시·멱등 키는 어떤 클라이언트 역할도 읽지 못한다.

alter table public.profiles enable row level security;
alter table public.outing_sessions enable row level security;
alter table public.session_members enable row level security;
alter table public.session_invites enable row level security;
alter table public.outing_events enable row level security;
alter table public.idempotency_keys enable row level security;

revoke all on table
  public.profiles,
  public.outing_sessions,
  public.session_members,
  public.session_invites,
  public.outing_events,
  public.idempotency_keys
from anon, authenticated;

-- 정책에서 쓰는 멤버십 확인. RLS 재귀를 피하려고 SECURITY DEFINER로 둔다.
create function private.is_active_member(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.session_members m
    where m.session_id = p_session_id
      and m.user_id = (select auth.uid())
      and m.status in ('JOINED', 'READY')
  );
$$;
revoke all on function private.is_active_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_active_member(uuid) to authenticated;

-- profiles: 본인만 읽고 표시 이름만 고친다
grant select (id, nickname, created_at, updated_at) on public.profiles to authenticated;
grant update (nickname) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- outing_sessions: 활성 참여자 읽기. owner_id는 auth 사용자 ID라 뺀다(방장은 session_members.role로 본다).
grant select (
  id, origin, destination, finish_type, starts_at, ends_at, transport_mode, max_members,
  budget_per_person, status, version, expires_at, created_at, updated_at
) on public.outing_sessions to authenticated;
create policy outing_sessions_select_member on public.outing_sessions
  for select to authenticated using ((select private.is_active_member(id)));

-- session_members: 같은 세션 활성 참여자끼리 공개 필드만
grant select (id, session_id, role, status, nickname, joined_at, left_at)
  on public.session_members to authenticated;
create policy session_members_select_member on public.session_members
  for select to authenticated using ((select private.is_active_member(session_id)));

-- outing_events: 활성 참여자 읽기. actor_id는 뺀다.
grant select (id, session_id, version, event_type, payload, created_at)
  on public.outing_events to authenticated;
create policy outing_events_select_member on public.outing_events
  for select to authenticated using ((select private.is_active_member(session_id)));

-- session_invites, idempotency_keys: 정책 없음 = 클라이언트 접근 불가
