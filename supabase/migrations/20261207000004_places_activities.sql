-- T06 전국 데이터 수직 슬라이스: 출처·장소·활동·수집 실행·격리.
-- 기준: docs/05 수집 실행 설계, docs/06 테이블 계약, ADR-025(저장 범위).
-- 클라이언트는 이 테이블을 직접 읽거나 쓰지 못한다. 쓰기는 service_role 수집 RPC, 읽기는 search_activities RPC.

create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  source_url text not null check (source_url ~ '^https://'),
  licence text not null,
  -- 저장·표시 허용 범위. 여기 적히지 않은 필드는 저장하지 않는다
  allowed_use text not null,
  attribution text not null,
  retention_days integer check (retention_days is null or retention_days > 0),
  sync_policy text not null,
  last_reviewed_at date not null
);

insert into public.data_sources (code, name, source_url, licence, allowed_use, attribution, sync_policy, last_reviewed_at)
values
  (
    'std-festival',
    '전국문화축제표준데이터',
    'https://www.data.go.kr/data/15013104/standard.do',
    '공공데이터법 제3조 제4항(영리 이용 금지·제한 불가), 제17조 제1항 제2호(제3자 권리 포함 정보는 제공 대상 제외). 데이터 페이지에 별도 이용허락범위 표기 없음(2026-12-07 확인)',
    '사실 필드만: 축제명, 개최장소, 시작·종료일, 도로명/지번 주소, 위도·경도, 주최기관명, 홈페이지(http/https), 데이터기준일자, 제공기관. 제외: 축제내용, 전화번호, 관련정보',
    '출처: 공공데이터포털 전국문화축제표준데이터, 제공기관 표기',
    'QUARTERLY_FULL_SNAPSHOT',
    '2026-12-07'
  ),
  (
    'std-event',
    '전국공연행사정보표준데이터',
    'https://www.data.go.kr/data/15013106/standard.do',
    '공공데이터법 제3조 제4항(영리 이용 금지·제한 불가), 제17조 제1항 제2호(제3자 권리 포함 정보는 제공 대상 제외). 데이터 페이지에 별도 이용허락범위 표기 없음(2026-12-07 확인)',
    '사실 필드만: 행사명, 장소, 시작·종료일, 시작·종료 시각, 요금정보(유료/무료/혼합), 관람요금 원문, 도로명/지번 주소, 위도·경도, 주최기관명, 홈페이지(http/https), 데이터기준일자, 제공기관. 제외: 행사내용, 전화번호, 할인정보, 유의사항, 예매정보',
    '출처: 공공데이터포털 전국공연행사정보표준데이터, 제공기관 표기',
    'QUARTERLY_FULL_SNAPSHOT',
    '2026-12-07'
  );

create table public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  -- 표준데이터 장소에는 업종 분류가 없다(VENUE). TourAPI·상가 연동 때 공식 분류 코드를 쓴다
  category_code text not null,
  address text,
  location extensions.geography(Point, 4326) not null,
  -- 광역자치단체 코드(ADR-022, 2026-07 기준). 주소로 판별 못 하면 null
  region_code text check (region_code is null or region_code ~ '^\d{2}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index places_location_gist on public.places using gist (location);
create index places_category_active_idx on public.places (category_code, active);

create table public.place_sources (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  source_id uuid not null references public.data_sources (id),
  external_id text not null,
  fetched_at timestamptz not null,
  source_updated_at date,
  source_url text not null,
  -- 허용된 필드만(ADR-025)
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  unique (source_id, external_id)
);
create index place_sources_place_idx on public.place_sources (place_id);

create table public.data_sync_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.data_sources (id),
  status text not null default 'RUNNING' check (status in ('RUNNING', 'PARTIAL', 'SUCCESS', 'FAILED')),
  input_sha256 text not null check (input_sha256 ~ '^[0-9a-f]{64}$'),
  -- 이 실행이 '지난 행사'를 판단한 날짜(Asia/Seoul)
  reference_date date not null,
  mapping_version text not null,
  counts jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_code text,
  constraint data_sync_runs_finished check ((status = 'RUNNING') = (finished_at is null))
);
-- 출처마다 동시에 하나만 실행
create unique index data_sync_runs_one_running on public.data_sync_runs (source_id) where status = 'RUNNING';
create index data_sync_runs_source_finished_idx on public.data_sync_runs (source_id, finished_at desc);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  category_code text not null check (category_code in ('FESTIVAL', 'PERFORMANCE_EVENT')),
  title text not null check (char_length(title) between 1 and 200),
  type text not null check (type in ('PERMANENT', 'EVENT')),
  -- 행사 기간은 Asia/Seoul 날짜. 날짜만 있는 행사를 자정 운영으로 해석하지 않으려고 date로 둔다(docs/06과 다름, ADR-025)
  event_start_date date,
  event_end_date date,
  local_start_time time,
  local_end_time time,
  duration_sec integer check (duration_sec is null or duration_sec > 0),
  duration_quality text not null default 'UNKNOWN',
  price_min_krw integer check (price_min_krw is null or price_min_krw >= 0),
  price_max_krw integer check (price_max_krw is null or price_max_krw >= 0),
  price_scope text not null default 'UNKNOWN' check (price_scope in ('PERSON', 'GROUP', 'UNKNOWN')),
  -- 원천의 유료/무료 구분. 가격 없음은 무료가 아니다
  fee_label text not null default 'UNKNOWN' check (fee_label in ('FREE', 'PAID', 'MIXED', 'UNKNOWN')),
  fee_text text check (fee_text is null or char_length(fee_text) <= 200),
  reservation_requirement text not null default 'UNKNOWN'
    check (reservation_requirement in ('REQUIRED', 'NOT_REQUIRED', 'UNKNOWN')),
  homepage_url text check (homepage_url is null or (homepage_url ~ '^https?://' and char_length(homepage_url) <= 500)),
  organizer text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint activities_event_dates check (
    type <> 'EVENT' or (event_start_date is not null and event_end_date is not null and event_end_date >= event_start_date)
  ),
  constraint activities_price_order check (price_min_krw is null or price_max_krw is null or price_min_krw <= price_max_krw)
);
create index activities_place_active_idx on public.activities (place_id, active);
create index activities_active_end_idx on public.activities (event_end_date) where active;

create table public.activity_sources (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  source_id uuid not null references public.data_sources (id),
  external_id text not null,
  provider_org_code text,
  provider_org_name text,
  fetched_at timestamptz not null,
  source_updated_at date,
  source_url text not null,
  last_seen_run_id uuid not null references public.data_sync_runs (id),
  field_provenance jsonb not null default '{}'::jsonb,
  unique (source_id, external_id)
);
create index activity_sources_activity_idx on public.activity_sources (activity_id);
create index activity_sources_run_idx on public.activity_sources (last_seen_run_id);

create table public.data_quarantine (
  id uuid primary key default gen_random_uuid(),
  sync_run_id uuid not null references public.data_sync_runs (id) on delete cascade,
  external_id text,
  row_number integer,
  reason_code text not null,
  -- 문제 열 이름만. 원본 값(전화번호 등)은 남기지 않는다
  field text,
  redacted_payload jsonb,
  created_at timestamptz not null default now()
);
create index data_quarantine_run_idx on public.data_quarantine (sync_run_id);

alter table public.data_sources enable row level security;
alter table public.places enable row level security;
alter table public.place_sources enable row level security;
alter table public.data_sync_runs enable row level security;
alter table public.activities enable row level security;
alter table public.activity_sources enable row level security;
alter table public.data_quarantine enable row level security;

revoke all on table
  public.data_sources, public.places, public.place_sources, public.data_sync_runs,
  public.activities, public.activity_sources, public.data_quarantine
from anon, authenticated;
