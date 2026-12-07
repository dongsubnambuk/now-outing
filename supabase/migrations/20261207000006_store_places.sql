-- T06b 상시 장소(카페·음식점·놀거리): 소상공인시장진흥공단 상가(상권)정보 파일.
-- 기준: ADR-026(저장 범위·업종 허용 목록). 행사(activities)와 달리 장소 자체가 발견 대상이다.
-- 클라이언트는 테이블을 직접 읽지 못한다. 쓰기는 service_role 수집 RPC, 읽기는 search_places RPC.

-- 출처가 무엇을 공급하는지: 행사(ACTIVITY) 또는 장소(PLACE). 수집 RPC가 섞이지 않게 막는다
alter table public.data_sources
  add column entity text not null default 'ACTIVITY' check (entity in ('ACTIVITY', 'PLACE'));

insert into public.data_sources (code, name, source_url, licence, allowed_use, attribution, sync_policy, last_reviewed_at, entity)
values (
  'sbiz-stores',
  '소상공인시장진흥공단 상가(상권)정보',
  'https://www.data.go.kr/data/15083033/fileData.do',
  '공공데이터포털 이용허락범위 "제한 없음", 비용 무료(데이터 페이지 표기, 2026-12-07 확인). 성명이 든 상호는 제공처가 가명 처리',
  '업종 허용 목록(ADR-026)에 든 업소의 사실 필드만: 상가업소번호, 상호명·지점명, 업종 소분류 코드·이름, 도로명(없으면 지번) 주소, 위도·경도, 시도 코드, 층. 운영시간·가격·전화번호는 원천에 없고 만들지 않는다',
  '출처: 소상공인시장진흥공단 상가(상권)정보(공공데이터포털)',
  'QUARTERLY_FULL_SNAPSHOT',
  '2026-12-07',
  'PLACE'
);

alter table public.places
  add column category_detail text check (category_detail is null or char_length(category_detail) <= 50),
  add column floor text check (floor is null or char_length(floor) <= 10),
  add constraint places_category_code check (
    category_code in ('VENUE', 'CAFE', 'BAKERY_DESSERT', 'RESTAURANT', 'PUB', 'ENTERTAINMENT', 'SPORTS_LEISURE')
  );

-- 장소 출처가 마지막으로 보인 실행. 스냅샷에서 사라진 업소를 비활성할 때 쓴다(행사 출처는 null)
alter table public.place_sources
  add column last_seen_run_id uuid references public.data_sync_runs (id);
create index place_sources_run_idx on public.place_sources (last_seen_run_id);

-- 활성 장소만 거리순으로 찾는 인덱스. 검색은 모두 active 조건을 쓰므로 전체 GIST 인덱스는 지운다(전국 86만 곳에서 약 58MB)
create index places_active_location_gist on public.places using gist (location) where active;
drop index public.places_location_gist;

-- 장소 출처 행에는 출처 URL·매핑 버전을 반복 저장하지 않는다(data_sources·data_sync_runs에 있다). 86만 행이라 용량 차이가 크다
alter table public.place_sources alter column source_url drop not null;

-- 수집 ------------------------------------------------------------------

-- 정규화된 업소(@now/providers NormalizedStore JSON) 배치를 상가업소번호 기준으로 upsert한다. 집합 연산으로 처리한다
create function public.ingest_place_upsert(p_run_id uuid, p_places jsonb, p_data_as_of date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.data_sync_runs := private.require_running(p_run_id);
  v_source public.data_sources;
  v_bad integer;
  v_distinct integer;
  v_inserted integer;
  v_updated integer;
  v_now timestamptz := now();
begin
  if jsonb_typeof(p_places) is distinct from 'array' or jsonb_array_length(p_places) > 5000 then
    perform private.fail('INVALID_INPUT', 'batch');
  end if;
  if p_data_as_of is null then
    perform private.fail('INVALID_INPUT', 'data_as_of');
  end if;
  select * into v_source from public.data_sources where id = v_run.source_id;
  if v_source.entity <> 'PLACE' then
    perform private.fail('INVALID_STATE', 'source_entity');
  end if;
  -- 빈 DB에 첫 적재를 하면 통계가 비어 있어 배치가 커질수록 계획이 나빠진다(실측: 4.8만 건에서 statement timeout).
  -- 마지막 통계 이후 바뀐 행이 살아 있는 행보다 많으면 통계를 다시 잡는다(첫 적재에서 로그 횟수만큼만 돈다)
  if exists (
    select 1 from pg_catalog.pg_stat_user_tables t
    where t.relid in ('public.places'::regclass, 'public.place_sources'::regclass)
      and t.n_mod_since_analyze > greatest(5000, t.n_live_tup)
  ) then
    analyze public.places;
    analyze public.place_sources;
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

  -- 이미 있는 업소: 장소 값 갱신, 다시 보였으면 활성
  with input as (
    select * from jsonb_to_recordset(p_places) as x(
      "externalId" text, name text, category text, "className" text, address text,
      latitude double precision, longitude double precision, "regionCode" text, floor text
    )
  ), upd as (
    update public.places p
    set name = i.name, category_code = i.category, category_detail = i."className", address = i.address,
        location = extensions.st_setsrid(extensions.st_makepoint(i.longitude, i.latitude), 4326)::extensions.geography,
        region_code = i."regionCode", floor = i.floor, active = true, updated_at = v_now
    from input i
    join public.place_sources ps on ps.source_id = v_source.id and ps.external_id = i."externalId"
    where p.id = ps.place_id
      -- 바뀐 값이 없으면 쓰지 않는다(분기마다 86만 행을 다시 쓰면 테이블이 부푼다). 'updated'는 실제로 바뀐 장소 수다
      and (
        (p.name, p.category_code, p.category_detail, p.address, p.region_code, p.floor, p.active)
          is distinct from (i.name, i.category, i."className", i.address, i."regionCode", i.floor, true)
        or not extensions.st_dwithin(
          p.location, extensions.st_setsrid(extensions.st_makepoint(i.longitude, i.latitude), 4326)::extensions.geography, 0.01
        )
      )
    returning p.id
  )
  select count(*) into v_updated from upd;

  update public.place_sources ps
  set fetched_at = v_now, source_updated_at = p_data_as_of, last_seen_run_id = p_run_id
  from jsonb_to_recordset(p_places) as i("externalId" text)
  where ps.source_id = v_source.id and ps.external_id = i."externalId";

  -- 새 업소: 장소와 출처 행을 같은 문장에서 만든다
  with fresh as materialized (
    select gen_random_uuid() as place_id, x.*
    from jsonb_to_recordset(p_places) as x(
      "externalId" text, name text, category text, "className" text, address text,
      latitude double precision, longitude double precision, "regionCode" text, floor text
    )
    where not exists (
      select 1 from public.place_sources ps where ps.source_id = v_source.id and ps.external_id = x."externalId"
    )
  ), ins_place as (
    insert into public.places (id, name, category_code, category_detail, address, location, region_code, floor, created_at, updated_at)
    select f.place_id, f.name, f.category, f."className", f.address,
           extensions.st_setsrid(extensions.st_makepoint(f.longitude, f.latitude), 4326)::extensions.geography,
           f."regionCode", f.floor, v_now, v_now
    from fresh f
    returning id
  ), ins_source as (
    insert into public.place_sources (place_id, source_id, external_id, fetched_at, source_updated_at, last_seen_run_id)
    select f.place_id, v_source.id, f."externalId", v_now, p_data_as_of, p_run_id
    from fresh f
    returning 1
  )
  -- WITH 안의 쓰기 문장은 본 쿼리가 읽지 않아도 끝까지 실행된다(ins_source 포함)
  select count(*) into v_inserted from ins_place;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated);
end;
$$;

-- 행사 수집 RPC(ingest_upsert)가 장소 출처에 쓰지 못하게 데이터 수준에서 막는다
create function private.check_activity_source_entity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select entity from public.data_sources where id = new.source_id) is distinct from 'ACTIVITY' then
    raise exception using errcode = 'PT409', message = 'INVALID_STATE', detail = 'source_entity';
  end if;
  return new;
end;
$$;

create trigger activity_sources_entity
before insert or update of source_id on public.activity_sources
for each row execute function private.check_activity_source_entity();

-- 실행 종료. 행사 출처는 T06과 같고, 장소 출처는 '이번 스냅샷에 없는 업소'를 비활성한다(축소 방지 포함)
create or replace function public.ingest_finish(p_run_id uuid, p_status text, p_counts jsonb, p_complete_snapshot boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.data_sync_runs := private.require_running(p_run_id);
  v_entity text;
  v_status text := p_status;
  v_error text;
  v_seen integer := 0;
  v_missing integer := 0;
  v_deactivated_missing integer := 0;
  v_deactivated_ended integer := 0;
begin
  if p_status is null or p_status not in ('SUCCESS', 'PARTIAL', 'FAILED') then
    perform private.fail('INVALID_INPUT', 'status');
  end if;
  if p_status <> 'SUCCESS' then
    v_error := 'REPORTED_' || p_status;
  end if;
  select entity into v_entity from public.data_sources where id = v_run.source_id;

  if v_entity = 'PLACE' then
    select count(*) into v_seen from public.place_sources
    where source_id = v_run.source_id and last_seen_run_id = p_run_id;
    select count(*) into v_missing
    from public.places p join public.place_sources s on s.place_id = p.id
    where s.source_id = v_run.source_id and p.active and s.last_seen_run_id is distinct from p_run_id;

    if v_status = 'SUCCESS' and coalesce(p_complete_snapshot, false) then
      -- 분기 사이 폐업은 수 % 수준이다. 30% 넘게 사라지면 파일 일부만 받은 것으로 보고 비활성하지 않는다
      if v_missing > greatest(20, ceil(v_seen * 0.3)) then
        v_status := 'PARTIAL';
        v_error := 'SNAPSHOT_SHRANK';
      else
        update public.places p set active = false, updated_at = now()
        from public.place_sources s
        where s.place_id = p.id and s.source_id = v_run.source_id and p.active
          and s.last_seen_run_id is distinct from p_run_id;
        get diagnostics v_deactivated_missing = row_count;
      end if;
    end if;
  else
    -- 기준일 전에 끝난 행사는 스냅샷 완전성과 관계없이 비활성
    update public.activities a set active = false, updated_at = now()
    from public.activity_sources s
    where s.activity_id = a.id and s.source_id = v_run.source_id and a.active
      and a.event_end_date < v_run.reference_date;
    get diagnostics v_deactivated_ended = row_count;

    select count(*) into v_seen from public.activity_sources
    where source_id = v_run.source_id and last_seen_run_id = p_run_id;
    select count(*) into v_missing
    from public.activities a join public.activity_sources s on s.activity_id = a.id
    where s.source_id = v_run.source_id and a.active and s.last_seen_run_id <> p_run_id;

    if v_status = 'SUCCESS' and coalesce(p_complete_snapshot, false) then
      -- 아직 끝나지 않은 행사가 한꺼번에 많이 사라지면 파일 손상·잘림으로 보고 비활성하지 않는다
      if v_missing > greatest(20, ceil(v_seen * 0.3)) then
        v_status := 'PARTIAL';
        v_error := 'SNAPSHOT_SHRANK';
      else
        update public.activities a set active = false, updated_at = now()
        from public.activity_sources s
        where s.activity_id = a.id and s.source_id = v_run.source_id and a.active and s.last_seen_run_id <> p_run_id;
        get diagnostics v_deactivated_missing = row_count;
      end if;
    end if;

    -- 활성 활동이 없는 장소는 비활성, 다시 생기면 활성
    update public.places p
    set active = x.has_active, updated_at = now()
    from (
      select ps.place_id, exists (select 1 from public.activities a where a.place_id = ps.place_id and a.active) as has_active
      from public.place_sources ps where ps.source_id = v_run.source_id
    ) x
    where p.id = x.place_id and p.active <> x.has_active;
  end if;

  update public.data_sync_runs
  set status = v_status, finished_at = now(), error_code = v_error,
      counts = coalesce(p_counts, '{}'::jsonb) || jsonb_build_object(
        'seen', v_seen, 'missingActive', v_missing,
        'deactivatedMissing', v_deactivated_missing, 'deactivatedEnded', v_deactivated_ended
      )
  where id = p_run_id;

  return jsonb_build_object(
    'status', v_status, 'errorCode', v_error, 'seen', v_seen, 'missingActive', v_missing,
    'deactivatedMissing', v_deactivated_missing, 'deactivatedEnded', v_deactivated_ended
  );
end;
$$;

-- 검색 ------------------------------------------------------------------

-- 반경·분류로 상시 장소를 거리순으로 찾는다. 운영시간·가격은 원천에 없으므로 항상 UNKNOWN이다.
-- 검색 좌표는 저장·기록하지 않는다. total은 1,000건까지만 센다(도심 반경 검색의 전체 계수 비용을 막는다).
create function public.search_places(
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

  select jsonb_build_object(
    'code', ds.code, 'name', ds.name,
    'lastSuccessAt', private.iso_utc(r.finished_at),
    'referenceDate', to_char(r.reference_date, 'YYYY-MM-DD')
  ) into v_source
  from public.data_sources ds
  left join lateral (
    select finished_at, reference_date from public.data_sync_runs
    where source_id = ds.id and status = 'SUCCESS'
    order by finished_at desc limit 1
  ) r on true
  where ds.code = 'sbiz-stores';

  return jsonb_build_object(
    'items', v_items,
    'total', least(v_total, 1000),
    'totalCapped', v_total > 1000,
    'truncated', v_total > jsonb_array_length(v_items),
    'sources', jsonb_build_array(v_source)
  );
end;
$$;

-- 행사 검색의 출처 상태에는 행사 출처만 넣는다(본문은 T06과 같고 마지막 출처 조회에 entity 조건만 더했다)
create or replace function public.search_activities(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer,
  p_from date,
  p_to date,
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
  v_uid uuid := auth.uid();
  v_origin extensions.geography;
  v_items jsonb;
  v_total integer;
  v_sources jsonb;
begin
  if v_uid is null then
    raise exception using errcode = 'PT401', message = 'UNAUTHENTICATED';
  end if;
  if p_radius_m is null or p_radius_m not between 100 and 50000 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'radius_m';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'date_range';
  end if;
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'limit';
  end if;
  if p_categories is not null and (
    cardinality(p_categories) = 0 or not (p_categories <@ array['FESTIVAL', 'PERFORMANCE_EVENT'])
  ) then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'categories';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception using errcode = 'PT422', message = 'INVALID_INPUT', detail = 'coordinate';
  end if;
  v_origin := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;

  with hits as (
    select
      a.id, a.title, a.category_code, a.event_start_date, a.event_end_date, a.local_start_time, a.local_end_time,
      a.fee_label, a.fee_text, a.homepage_url, a.organizer,
      p.id as place_id, p.name as place_name, p.address, p.region_code,
      extensions.st_y(p.location::extensions.geometry) as lat,
      extensions.st_x(p.location::extensions.geometry) as lng,
      extensions.st_distance(p.location, v_origin) as dist,
      s.provider_org_name, s.source_updated_at, s.fetched_at,
      ds.code as source_code, ds.name as source_name, ds.attribution, ds.source_url,
      count(*) over () as total
    from public.activities a
    join public.places p on p.id = a.place_id
    join public.activity_sources s on s.activity_id = a.id
    join public.data_sources ds on ds.id = s.source_id
    where a.active and p.active
      and a.event_start_date <= p_to and a.event_end_date >= p_from
      and (p_categories is null or a.category_code = any (p_categories))
      and extensions.st_dwithin(p.location, v_origin, p_radius_m)
    order by dist, a.event_start_date, a.id
    limit p_limit
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'activityId', h.id,
      'title', h.title,
      'categoryCode', h.category_code,
      'eventStartDate', to_char(h.event_start_date, 'YYYY-MM-DD'),
      'eventEndDate', to_char(h.event_end_date, 'YYYY-MM-DD'),
      'localStartTime', to_char(h.local_start_time, 'HH24:MI'),
      'localEndTime', to_char(h.local_end_time, 'HH24:MI'),
      'fee', jsonb_build_object('label', h.fee_label, 'text', h.fee_text),
      'homepageUrl', h.homepage_url,
      'organizer', h.organizer,
      'place', jsonb_build_object(
        'placeId', h.place_id, 'name', h.place_name, 'address', h.address, 'regionCode', h.region_code,
        'location', jsonb_build_object('latitude', h.lat, 'longitude', h.lng),
        'distanceM', round(h.dist)::integer
      ),
      'source', jsonb_build_object(
        'code', h.source_code, 'name', h.source_name, 'providerOrg', h.provider_org_name,
        'dataAsOf', to_char(h.source_updated_at, 'YYYY-MM-DD'),
        'fetchedAt', private.iso_utc(h.fetched_at),
        'attribution', h.attribution, 'url', h.source_url
      ),
      'quality', jsonb_build_object(
        'schedule', case when h.local_start_time is null then 'DATE_ONLY' else 'START_TIME_LISTED' end,
        'price', case
          when h.fee_text is not null then 'TEXT_ONLY'
          when h.fee_label <> 'UNKNOWN' then 'LABEL_ONLY'
          else 'UNKNOWN' end,
        'reservation', 'UNKNOWN',
        'coordinates', 'PROVIDER'
      )
    ) order by h.dist, h.event_start_date, h.id), '[]'::jsonb),
    coalesce(max(h.total), 0)
  into v_items, v_total
  from hits h;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', ds.code, 'name', ds.name,
    'lastSuccessAt', private.iso_utc(r.finished_at),
    'referenceDate', to_char(r.reference_date, 'YYYY-MM-DD')
  ) order by ds.code), '[]'::jsonb)
  into v_sources
  from public.data_sources ds
  left join lateral (
    select finished_at, reference_date from public.data_sync_runs
    where source_id = ds.id and status = 'SUCCESS'
    order by finished_at desc limit 1
  ) r on true
  where ds.entity = 'ACTIVITY';

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'truncated', v_total > jsonb_array_length(v_items),
    'sources', v_sources
  );
end;
$$;

-- 권한
revoke all on function private.check_activity_source_entity() from public, anon, authenticated;

revoke all on function
  public.ingest_place_upsert(uuid, jsonb, date),
  public.search_places(double precision, double precision, integer, text[], integer)
from public, anon, authenticated;

grant execute on function public.ingest_place_upsert(uuid, jsonb, date) to service_role;
grant execute on function public.search_places(double precision, double precision, integer, text[], integer)
to authenticated;
