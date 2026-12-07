-- T06c 상시 장소 온디맨드 캐시(ADR-027): 전국 업소를 미리 저장하지 않고, 검색된 지역만 상가 OpenAPI로 받아 캐시한다.
-- 무료 플랜 DB 500MB 안에 두려고 캐시 장소 수 상한과 오래 안 쓴 지역부터 지우는 정리를 둔다.
-- 쓰기는 Edge Function(service_role)만 한다. 읽기는 기존 search_places RPC.

insert into public.data_sources (code, name, source_url, licence, allowed_use, attribution, sync_policy, last_reviewed_at, entity)
values (
  'sbiz-api',
  '소상공인시장진흥공단 상가(상권)정보 API',
  'https://www.data.go.kr/data/15012005/openapi.do',
  '공공데이터포털 이용허락범위 "제한 없음", 비용 무료(데이터 페이지 표기, 2026-12-04 확인). 성명이 든 상호는 제공처가 가명 처리',
  'ADR-026과 같은 업종 허용 목록·사실 필드만. 검색된 지역(격자 셀)만 캐시하고 오래 안 쓴 셀은 지운다(ADR-027)',
  '출처: 소상공인시장진흥공단 상가(상권)정보(공공데이터포털)',
  'ON_DEMAND_CACHE',
  '2026-12-07',
  'PLACE'
);

-- 격자 셀(약 2.5km, @now/providers commercial-api.ts). 셀 하나 = API 반경 조회 한 묶음
create table public.place_cache_cells (
  cell_id text primary key check (cell_id ~ '^g2500:-?\d+:-?\d+$'),
  source_id uuid not null references public.data_sources (id),
  center extensions.geography(Point, 4326) not null,
  status text not null check (status in ('FETCHING', 'READY', 'FAILED')),
  lease_until timestamptz,
  fetched_at timestamptz,
  -- 원천 기준년월의 말일
  source_data_as_of date,
  item_count integer not null default 0 check (item_count >= 0),
  api_calls integer not null default 0 check (api_calls >= 0),
  error_code text check (error_code is null or char_length(error_code) <= 60),
  last_accessed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint place_cache_cells_lease check ((status = 'FETCHING') = (lease_until is not null))
);
create index place_cache_cells_lru_idx on public.place_cache_cells (last_accessed_at) where status <> 'FETCHING';
create index place_cache_cells_center_gist on public.place_cache_cells using gist (center);
create index place_cache_cells_source_idx on public.place_cache_cells (source_id);

-- 캐시 장소는 셀에 묶인다. 셀을 지우면 장소·출처 행도 지워진다(파일 출처 장소는 null)
alter table public.places add column cache_cell_id text references public.place_cache_cells (cell_id) on delete cascade;
create index places_cache_cell_idx on public.places (cache_cell_id) where cache_cell_id is not null;

-- 제공처 하루 호출 수(Asia/Seoul 날짜). 개발계정 일 10,000건을 넘지 않게 한다
create table public.provider_api_usage (
  source_id uuid not null references public.data_sources (id),
  usage_date date not null,
  calls integer not null default 0 check (calls >= 0),
  primary key (source_id, usage_date)
);

-- 사용자별 시간당 새 셀 요청 수. 한 사용자가 전국을 훑어 하루 한도를 다 쓰지 못하게 한다. 위치는 남기지 않는다
create table public.place_cache_user_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_hour timestamptz not null,
  cells integer not null default 0 check (cells >= 0),
  primary key (user_id, usage_hour)
);

alter table public.place_cache_cells enable row level security;
alter table public.provider_api_usage enable row level security;
alter table public.place_cache_user_usage enable row level security;
revoke all on table public.place_cache_cells, public.provider_api_usage, public.place_cache_user_usage
from anon, authenticated;

-- 캐시 RPC(service_role 전용) -------------------------------------------------

-- 검색 지역 셀을 확인하고, 새로 받아야 할 셀에 임대(lease)를 건다.
-- 반환: toFetch(이 호출자가 받을 셀), busy(다른 요청이 받는 중), limited(사용자 한도·키 없음), cooling(최근 실패, 10분 뒤 재시도)
create function public.place_cache_claim(
  p_user_id uuid,
  p_cell_ids text[],
  p_ttl_days integer,
  p_lease_sec integer,
  p_user_hourly_cap integer,
  p_fetch_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_id text;
  v_cell public.place_cache_cells;
  v_hour timestamptz := date_trunc('hour', now());
  v_used integer;
  v_granted integer := 0;
  v_to_fetch text[] := '{}'::text[];
  v_busy text[] := '{}'::text[];
  v_limited text[] := '{}'::text[];
  v_cooling text[] := '{}'::text[];
  v_iy integer;
  v_ix integer;
begin
  if p_user_id is null or p_cell_ids is null or cardinality(p_cell_ids) not between 1 and 64 then
    perform private.fail('INVALID_INPUT', 'cells');
  end if;
  if p_ttl_days not between 1 and 365 or p_lease_sec not between 10 and 600 or p_user_hourly_cap not between 0 and 1000 then
    perform private.fail('INVALID_INPUT', 'config');
  end if;
  select id into v_source_id from public.data_sources where code = 'sbiz-api';

  select coalesce(sum(cells), 0) into v_used from public.place_cache_user_usage
  where user_id = p_user_id and usage_hour = v_hour;

  update public.place_cache_cells set last_accessed_at = now() where cell_id = any (p_cell_ids);

  -- 셀 ID 순서로 잠가 교착을 피한다
  for v_id in select distinct x from unnest(p_cell_ids) as x order by x loop
    if v_id !~ '^g2500:-?\d+:-?\d+$' then
      perform private.fail('INVALID_INPUT', 'cell_id');
    end if;
    select * into v_cell from public.place_cache_cells where cell_id = v_id for update;
    if v_cell.cell_id is not null and v_cell.status = 'READY'
       and v_cell.fetched_at > now() - make_interval(days => p_ttl_days) then
      continue;
    end if;
    if v_cell.cell_id is not null and v_cell.status = 'FETCHING' and v_cell.lease_until > now() then
      v_busy := v_busy || v_id;
      continue;
    end if;
    if v_cell.cell_id is not null and v_cell.error_code is not null and v_cell.status <> 'FETCHING'
       and v_cell.updated_at > now() - interval '10 minutes' then
      v_cooling := v_cooling || v_id;
      continue;
    end if;
    if not coalesce(p_fetch_enabled, false) or v_used + v_granted >= p_user_hourly_cap then
      v_limited := v_limited || v_id;
      continue;
    end if;

    if v_cell.cell_id is null then
      v_iy := split_part(v_id, ':', 2)::integer;
      v_ix := split_part(v_id, ':', 3)::integer;
      -- 셀 중심(@now/providers cellAt과 같은 계산): 위도 칸 2500/111320도, 경도 칸 2500/(111320·cos 36°)도
      insert into public.place_cache_cells (cell_id, source_id, center, status, lease_until)
      values (
        v_id, v_source_id,
        extensions.st_setsrid(extensions.st_makepoint(
          (v_ix + 0.5) * 2500.0 / (111320.0 * cos(radians(36.0))),
          (v_iy + 0.5) * 2500.0 / 111320.0
        ), 4326)::extensions.geography,
        'FETCHING', now() + make_interval(secs => p_lease_sec)
      )
      on conflict (cell_id) do nothing;
      if not found then
        v_busy := v_busy || v_id;
        continue;
      end if;
    else
      update public.place_cache_cells
      set status = 'FETCHING', lease_until = now() + make_interval(secs => p_lease_sec), updated_at = now()
      where cell_id = v_id;
    end if;
    v_to_fetch := v_to_fetch || v_id;
    v_granted := v_granted + 1;
  end loop;

  if v_granted > 0 then
    insert into public.place_cache_user_usage (user_id, usage_hour, cells) values (p_user_id, v_hour, v_granted)
    on conflict (user_id, usage_hour) do update set cells = public.place_cache_user_usage.cells + excluded.cells;
  end if;

  return jsonb_build_object(
    'toFetch', to_jsonb(v_to_fetch), 'busy', to_jsonb(v_busy),
    'limited', to_jsonb(v_limited), 'cooling', to_jsonb(v_cooling)
  );
end;
$$;

-- 하루 호출 예산에서 p_calls만큼 가져간다. 넘으면 false(호출하지 않는다)
create function public.api_budget_take(p_source_code text, p_calls integer, p_daily_cap integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_ok boolean;
begin
  if p_calls not between 1 and 100 or p_daily_cap not between 0 and 1000000 then
    perform private.fail('INVALID_INPUT', 'budget');
  end if;
  select id into v_source_id from public.data_sources where code = p_source_code;
  if v_source_id is null then
    perform private.fail('NOT_FOUND', 'source');
  end if;
  insert into public.provider_api_usage (source_id, usage_date) values (v_source_id, v_day) on conflict do nothing;
  update public.provider_api_usage set calls = calls + p_calls
  where source_id = v_source_id and usage_date = v_day and calls + p_calls <= p_daily_cap
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

-- 받은 셀 저장: 셀 안 업소를 upsert하고, 이번에 없는 이 셀 업소는 지운다(캐시라 비활성 대신 삭제)
create function public.place_cache_store(p_cell_id text, p_places jsonb, p_data_as_of date, p_api_calls integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cell public.place_cache_cells;
  v_bad integer;
  v_distinct integer;
  v_inserted integer;
  v_updated integer;
  v_deleted integer;
  v_now timestamptz := now();
begin
  select * into v_cell from public.place_cache_cells where cell_id = p_cell_id for update;
  if v_cell.cell_id is null then
    perform private.fail('NOT_FOUND', 'cell');
  end if;
  if v_cell.status <> 'FETCHING' then
    perform private.fail('INVALID_STATE', 'cell_not_fetching');
  end if;
  if jsonb_typeof(p_places) is distinct from 'array' or jsonb_array_length(p_places) > 40000 then
    perform private.fail('INVALID_INPUT', 'batch');
  end if;
  if p_api_calls is null or p_api_calls < 0 then
    perform private.fail('INVALID_INPUT', 'api_calls');
  end if;

  select
    count(*) filter (
      where coalesce(x."externalId", '') = '' or coalesce(x.name, '') = '' or x.category is null
         or x.category not in ('CAFE', 'BAKERY_DESSERT', 'RESTAURANT', 'PUB', 'ENTERTAINMENT', 'SPORTS_LEISURE')
         or x.latitude is null or x.longitude is null
         or x.latitude not between 33 and 38.7 or x.longitude not between 124.5 and 132
         or x."regionCode" is null or x."regionCode" !~ '^\d{2}$'
    ),
    count(distinct x."externalId")
  into v_bad, v_distinct
  from jsonb_to_recordset(p_places) as x("externalId" text, name text, category text, latitude double precision,
    longitude double precision, "regionCode" text);
  if v_bad > 0 then
    perform private.fail('INVALID_INPUT', 'place');
  end if;
  if v_distinct <> jsonb_array_length(p_places) then
    perform private.fail('INVALID_INPUT', 'duplicate_external_id');
  end if;

  -- 이번 응답에 없는 이 셀 업소(폐업·이전)는 지운다
  with gone as (
    delete from public.places p
    using public.place_sources ps
    where ps.place_id = p.id and ps.source_id = v_cell.source_id and p.cache_cell_id = p_cell_id
      and not exists (
        select 1 from jsonb_to_recordset(p_places) as i("externalId" text) where i."externalId" = ps.external_id
      )
    returning p.id
  )
  select count(*) into v_deleted from gone;

  -- 이미 있는 업소(이웃 셀에서 옮겨 온 경우 포함): 바뀐 값만 쓴다
  with input as (
    select * from jsonb_to_recordset(p_places) as x(
      "externalId" text, name text, category text, "className" text, address text,
      latitude double precision, longitude double precision, "regionCode" text, floor text
    )
  ), upd as (
    update public.places p
    set name = i.name, category_code = i.category, category_detail = i."className", address = i.address,
        location = extensions.st_setsrid(extensions.st_makepoint(i.longitude, i.latitude), 4326)::extensions.geography,
        region_code = i."regionCode", floor = i.floor, active = true, cache_cell_id = p_cell_id, updated_at = v_now
    from input i
    join public.place_sources ps on ps.source_id = v_cell.source_id and ps.external_id = i."externalId"
    where p.id = ps.place_id
      and (
        (p.name, p.category_code, p.category_detail, p.address, p.region_code, p.floor, p.active, p.cache_cell_id)
          is distinct from (i.name, i.category, i."className", i.address, i."regionCode", i.floor, true, p_cell_id)
        or not extensions.st_dwithin(
          p.location, extensions.st_setsrid(extensions.st_makepoint(i.longitude, i.latitude), 4326)::extensions.geography, 0.01
        )
      )
    returning p.id
  )
  select count(*) into v_updated from upd;

  update public.place_sources ps
  set fetched_at = v_now, source_updated_at = p_data_as_of
  from jsonb_to_recordset(p_places) as i("externalId" text)
  where ps.source_id = v_cell.source_id and ps.external_id = i."externalId";

  with fresh as materialized (
    select gen_random_uuid() as place_id, x.*
    from jsonb_to_recordset(p_places) as x(
      "externalId" text, name text, category text, "className" text, address text,
      latitude double precision, longitude double precision, "regionCode" text, floor text
    )
    where not exists (
      select 1 from public.place_sources ps where ps.source_id = v_cell.source_id and ps.external_id = x."externalId"
    )
  ), ins_place as (
    insert into public.places (
      id, name, category_code, category_detail, address, location, region_code, floor, cache_cell_id, created_at, updated_at
    )
    select f.place_id, f.name, f.category, f."className", f.address,
           extensions.st_setsrid(extensions.st_makepoint(f.longitude, f.latitude), 4326)::extensions.geography,
           f."regionCode", f.floor, p_cell_id, v_now, v_now
    from fresh f
    returning id
  ), ins_source as (
    insert into public.place_sources (place_id, source_id, external_id, fetched_at, source_updated_at)
    select f.place_id, v_cell.source_id, f."externalId", v_now, p_data_as_of
    from fresh f
    returning 1
  )
  select count(*) into v_inserted from ins_place;

  update public.place_cache_cells
  set status = 'READY', lease_until = null, fetched_at = v_now, source_data_as_of = p_data_as_of,
      item_count = jsonb_array_length(p_places), api_calls = api_calls + p_api_calls, error_code = null,
      updated_at = v_now
  where cell_id = p_cell_id;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'deleted', v_deleted);
end;
$$;

-- 받기 실패: 예전에 받은 적이 있으면 옛 캐시를 READY로 남기고(오래됨 표시는 fetched_at), 없으면 FAILED
create function public.place_cache_fail(p_cell_id text, p_error_code text, p_api_calls integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_error_code is null or char_length(p_error_code) not between 1 and 60 then
    perform private.fail('INVALID_INPUT', 'error_code');
  end if;
  update public.place_cache_cells
  set status = case when fetched_at is null then 'FAILED' else 'READY' end,
      lease_until = null, error_code = p_error_code, api_calls = api_calls + greatest(coalesce(p_api_calls, 0), 0),
      updated_at = now()
  where cell_id = p_cell_id and status = 'FETCHING';
end;
$$;

-- 캐시 장소가 상한을 넘으면 오래 안 쓴 셀부터 지운다. 지운 셀 수를 돌려준다
create function public.place_cache_evict(p_max_places integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_deleted integer;
begin
  if p_max_places is null or p_max_places < 0 then
    perform private.fail('INVALID_INPUT', 'max_places');
  end if;
  select coalesce(sum(item_count), 0) into v_total from public.place_cache_cells where status <> 'FETCHING';
  if v_total <= p_max_places then
    return 0;
  end if;
  with ordered as (
    select cell_id, item_count,
           sum(item_count) over (order by last_accessed_at, cell_id) as cum
    from public.place_cache_cells
    where status <> 'FETCHING'
  ), gone as (
    delete from public.place_cache_cells c
    using ordered o
    where c.cell_id = o.cell_id and o.cum - o.item_count < v_total - p_max_places
    returning 1
  )
  select count(*) into v_deleted from gone;
  return v_deleted;
end;
$$;

-- 검색 ------------------------------------------------------------------

-- 출처 상태에 장소 출처를 모두 넣는다(파일·API 캐시). 본문은 T06b와 같고 출처 조회만 바꿨다
create or replace function public.search_places(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer,
  p_categories text[] default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_origin extensions.geography;
  v_items jsonb;
  v_total integer;
  v_source jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'PT401', message = 'UNAUTHENTICATED';
  end if;
  if p_radius_m is null or p_radius_m not between 100 and 20000 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'radius_m';
  end if;
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'limit';
  end if;
  if p_categories is not null and (
    cardinality(p_categories) = 0
    or not (p_categories <@ array['CAFE', 'BAKERY_DESSERT', 'RESTAURANT', 'PUB', 'ENTERTAINMENT', 'SPORTS_LEISURE'])
  ) then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'categories';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'coordinate';
  end if;
  v_origin := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  with hits as (
    select
      p.id, p.name, p.category_code, p.category_detail, p.address, p.region_code, p.floor,
      extensions.st_y(p.location::extensions.geometry) as lat,
      extensions.st_x(p.location::extensions.geometry) as lng,
      extensions.st_distance(p.location, v_origin) as dist,
      s.source_updated_at, s.fetched_at,
      ds.code as source_code, ds.name as source_name, ds.attribution, ds.source_url
    from public.places p
    join public.place_sources s on s.place_id = p.id
    join public.data_sources ds on ds.id = s.source_id and ds.entity = 'PLACE'
    where p.active
      and p.category_code <> 'VENUE'
      and (p_categories is null or p.category_code = any (p_categories))
      and extensions.st_dwithin(p.location, v_origin, p_radius_m)
    order by p.location operator(extensions.<->) v_origin, p.id
    limit p_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'placeId', h.id,
    'name', h.name,
    'categoryCode', h.category_code,
    'categoryDetail', h.category_detail,
    'address', h.address,
    'regionCode', h.region_code,
    'floor', h.floor,
    'location', jsonb_build_object('latitude', h.lat, 'longitude', h.lng),
    'distanceM', round(h.dist)::integer,
    'source', jsonb_build_object(
      'code', h.source_code, 'name', h.source_name,
      'dataAsOf', to_char(h.source_updated_at, 'YYYY-MM-DD'),
      'fetchedAt', private.iso_utc(h.fetched_at),
      'attribution', h.attribution, 'url', h.source_url
    ),
    'quality', jsonb_build_object(
      'hours', 'UNKNOWN', 'price', 'UNKNOWN', 'reservation', 'UNKNOWN',
      'openStatus', 'REGISTERED_AT_SOURCE_DATE', 'coordinates', 'PROVIDER'
    )
  ) order by h.dist, h.id), '[]'::jsonb)
  into v_items
  from hits h;

  select count(*) into v_total from (
    select 1 from public.places p
    where p.active and p.category_code <> 'VENUE'
      and (p_categories is null or p.category_code = any (p_categories))
      and extensions.st_dwithin(p.location, v_origin, p_radius_m)
    limit 1001
  ) c;

  -- 장소 출처 전부. 파일 출처는 마지막 성공 수집, API 캐시 출처는 이 검색 지역 셀 중 가장 오래된 수집 시각
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', ds.code, 'name', ds.name,
    'lastSuccessAt', private.iso_utc(coalesce(r.finished_at, c.fetched_at)),
    'referenceDate', to_char(coalesce(r.reference_date, (c.fetched_at at time zone 'Asia/Seoul')::date), 'YYYY-MM-DD')
  ) order by ds.code), '[]'::jsonb) into v_source
  from public.data_sources ds
  left join lateral (
    select finished_at, reference_date from public.data_sync_runs
    where source_id = ds.id and status = 'SUCCESS'
    order by finished_at desc limit 1
  ) r on true
  left join lateral (
    select min(cc.fetched_at) as fetched_at from public.place_cache_cells cc
    where cc.source_id = ds.id and cc.fetched_at is not null
      and extensions.st_dwithin(cc.center, v_origin, p_radius_m + 2000)
  ) c on true
  where ds.entity = 'PLACE';

  return jsonb_build_object(
    'items', v_items,
    'total', least(v_total, 1000),
    'totalCapped', v_total > 1000,
    'truncated', v_total > jsonb_array_length(v_items),
    'sources', v_source
  );
end;
$$;

-- 권한
revoke all on function
  public.place_cache_claim(uuid, text[], integer, integer, integer, boolean),
  public.api_budget_take(text, integer, integer),
  public.place_cache_store(text, jsonb, date, integer),
  public.place_cache_fail(text, text, integer),
  public.place_cache_evict(integer)
from public, anon, authenticated;

grant execute on function
  public.place_cache_claim(uuid, text[], integer, integer, integer, boolean),
  public.api_budget_take(text, integer, integer),
  public.place_cache_store(text, jsonb, date, integer),
  public.place_cache_fail(text, text, integer),
  public.place_cache_evict(integer)
to service_role;
