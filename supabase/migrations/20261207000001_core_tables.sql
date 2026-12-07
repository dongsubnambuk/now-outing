-- T05 핵심 테이블: 프로필, 외출방, 참여자, 초대, 이벤트, 멱등 키.
-- 기준: docs/06 테이블 계약, docs/07 상태, docs/09 보존. 결정: ADR-024.
-- 시각은 timestamptz(UTC 저장), 금액 KRW 정수, 좌표 geography(Point,4326).
-- itineraries·preferences·constraints·feedback·places는 해당 기능 작업(T06·T09·T10)에서 추가한다.

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- PostgREST로 노출하지 않는 내부 함수용 스키마
create schema if not exists private;
revoke all on schema private from public;

-- 이 프로젝트의 테이블은 모두 명시적으로 권한을 준다(Supabase 기본 grant를 쓰지 않는다).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- 마지막으로 쓴 표시 이름. 본인만 읽는다. 다른 참여자에게는 session_members.nickname만 보인다.
  nickname text check (nickname is null or char_length(nickname) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.outing_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  origin extensions.geography(Point, 4326) not null,
  destination extensions.geography(Point, 4326),
  finish_type text not null check (finish_type in ('RETURN_TO_ORIGIN', 'FIXED', 'ANYWHERE')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  transport_mode text not null check (transport_mode in ('WALK', 'CAR', 'TRANSIT')),
  max_members smallint not null check (max_members between 1 and 6),
  budget_per_person integer check (budget_per_person is null or budget_per_person >= 0),
  status text not null default 'CREATED' check (
    status in ('CREATED', 'WAITING', 'SELECTING', 'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED')
  ),
  version bigint not null default 0 check (version >= 0),
  -- 외출 종료 24시간 뒤 만료(docs/09 기본 보존안 초안)
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint outing_sessions_time_order check (ends_at > starts_at),
  constraint outing_sessions_fixed_destination check (finish_type <> 'FIXED' or destination is not null),
  constraint outing_sessions_expiry_after_end check (expires_at >= ends_at)
);
create index outing_sessions_owner_created_idx on public.outing_sessions (owner_id, created_at);
create index outing_sessions_expires_idx on public.outing_sessions (expires_at)
  where status not in ('COMPLETED', 'CANCELLED', 'EXPIRED');

create table public.session_members (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.outing_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('OWNER', 'MEMBER')),
  status text not null default 'JOINED' check (status in ('JOINED', 'READY', 'LEFT')),
  -- 세션별 표시 이름. 다른 세션 참여자에게 이름 변경이 드러나지 않도록 세션마다 따로 둔다.
  nickname text not null check (char_length(nickname) between 1 and 20),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (session_id, user_id),
  constraint session_members_left_at check ((status = 'LEFT') = (left_at is not null))
);
-- 활성 방장은 세션당 1명
create unique index session_members_one_owner on public.session_members (session_id)
  where role = 'OWNER' and status <> 'LEFT';
create index session_members_user_status_idx on public.session_members (user_id, status);

create table public.session_invites (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.outing_sessions (id) on delete cascade,
  -- 원문 토큰은 저장하지 않는다. sha256(토큰)만 둔다.
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index session_invites_session_idx on public.session_invites (session_id);
create index session_invites_created_by_idx on public.session_invites (created_by);

create table public.outing_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.outing_sessions (id) on delete cascade,
  version bigint not null check (version >= 1),
  actor_id uuid references public.profiles (id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (session_id, version)
);
-- 사용자 삭제 시 on delete set null이 빠르게 돌도록
create index outing_events_actor_idx on public.outing_events (actor_id) where actor_id is not null;

-- 요청 재전송 멱등 처리. 같은 사용자·작업·키면 저장된 응답을 돌려준다.
create table public.idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  scope text not null,
  key text not null check (char_length(key) between 8 and 128),
  request_hash bytea not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, scope, key)
);
create index idempotency_keys_created_idx on public.idempotency_keys (created_at);
