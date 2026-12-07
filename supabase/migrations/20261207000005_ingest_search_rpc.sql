-- T06 수집 RPC(service_role 전용)와 활동 검색 RPC(로그인 사용자).
-- 수집: ingest_begin → ingest_upsert(배치 반복) → ingest_quarantine → ingest_finish.
-- 미관측 행사 비활성은 '완전한 스냅샷'이 SUCCESS로 끝났을 때만, 그리고 갑자기 많이 사라지면 하지 않는다(docs/05 7번).

-- 수집 ------------------------------------------------------------------

create function public.ingest_begin(
  p_source_code text,
  p_input_sha256 text,
  p_reference_date date,
  p_mapping_version text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_id uuid;
  v_run_id uuid;
begin
  select id into v_source_id from public.data_sources where code = p_source_code;
  if v_source_id is null then
    perform private.fail('NOT_FOUND', 'source');
  end if;
  -- 1시간 넘게 RUNNING이면 중단된 실행으로 본다
  update public.data_sync_runs
  set status = 'FAILED', finished_at = now(), error_code = 'STALE_RUN'
  where source_id = v_source_id and status = 'RUNNING' and started_at < now() - interval '1 hour';

  begin
    insert into public.data_sync_runs (source_id, input_sha256, reference_date, mapping_version)
    values (v_source_id, p_input_sha256, p_reference_date, p_mapping_version)
    returning id into v_run_id;
  exception when unique_violation then
    perform private.fail('INVALID_STATE', 'run_in_progress');
  end;
  return v_run_id;
end;
$$;

create function private.require_running(p_run_id uuid)
returns public.data_sync_runs
language plpgsql
set search_path = ''
as $$
declare
  v_run public.data_sync_runs;
begin
  select * into v_run from public.data_sync_runs where id = p_run_id for update;
  if v_run.id is null then
    perform private.fail('NOT_FOUND', 'run');
  end if;
  if v_run.status <> 'RUNNING' then
    perform private.fail('INVALID_STATE', 'run_not_running');
  end if;
  return v_run;
end;
$$;

-- 정규화된 활동(@now/providers NormalizedActivity JSON) 배치를 출처 ID 기준으로 upsert한다
create function public.ingest_upsert(p_run_id uuid, p_activities jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.data_sync_runs := private.require_running(p_run_id);
  v_source public.data_sources;
  v jsonb;
  v_venue jsonb;
  v_place_id uuid;
  v_activity_id uuid;
  v_location extensions.geography;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_now timestamptz := now();
begin
  if jsonb_typeof(p_activities) is distinct from 'array' or jsonb_array_length(p_activities) > 1000 then
    perform private.fail('INVALID_INPUT', 'batch');
  end if;
  select * into v_source from public.data_sources where id = v_run.source_id;

  for v in select value from jsonb_array_elements(p_activities) loop
    v_venue := v -> 'venue';
    if coalesce(v ->> 'externalId', '') = '' or coalesce(v_venue ->> 'key', '') = '' then
      perform private.fail('INVALID_INPUT', 'external_id');
    end if;
    v_location := private.point((v_venue ->> 'latitude')::double precision, (v_venue ->> 'longitude')::double precision);

    -- 장소
    select place_id into v_place_id from public.place_sources
    where source_id = v_source.id and external_id = v_venue ->> 'key';
    if v_place_id is null then
      insert into public.places (name, category_code, address, location, region_code)
      values (v_venue ->> 'name', 'VENUE', v_venue ->> 'address', v_location, v_venue ->> 'regionCode')
      returning id into v_place_id;
      insert into public.place_sources (place_id, source_id, external_id, fetched_at, source_updated_at, source_url, metadata)
      values (
        v_place_id, v_source.id, v_venue ->> 'key', v_now, (v ->> 'sourceUpdatedAt')::date, v_source.source_url,
        jsonb_build_object('legacyAddress', coalesce((v_venue ->> 'legacyAddress')::boolean, false))
      );
    else
      update public.places
      set name = v_venue ->> 'name', address = v_venue ->> 'address', location = v_location,
          region_code = v_venue ->> 'regionCode', active = true, updated_at = v_now
      where id = v_place_id;
      update public.place_sources
      set fetched_at = v_now, source_updated_at = (v ->> 'sourceUpdatedAt')::date,
          metadata = jsonb_build_object('legacyAddress', coalesce((v_venue ->> 'legacyAddress')::boolean, false))
      where source_id = v_source.id and external_id = v_venue ->> 'key';
    end if;

    -- 활동
    select activity_id into v_activity_id from public.activity_sources
    where source_id = v_source.id and external_id = v ->> 'externalId';
    if v_activity_id is null then
      insert into public.activities (
        place_id, category_code, title, type, event_start_date, event_end_date, local_start_time, local_end_time,
        fee_label, fee_text, homepage_url, organizer
      ) values (
        v_place_id, v ->> 'categoryCode', v ->> 'title', 'EVENT', (v ->> 'eventStartDate')::date,
        (v ->> 'eventEndDate')::date, (v ->> 'localStartTime')::time, (v ->> 'localEndTime')::time,
        v ->> 'feeLabel', v ->> 'feeText', v ->> 'homepageUrl', v ->> 'organizer'
      ) returning id into v_activity_id;
      insert into public.activity_sources (
        activity_id, source_id, external_id, provider_org_code, provider_org_name, fetched_at, source_updated_at,
        source_url, last_seen_run_id, field_provenance
      ) values (
        v_activity_id, v_source.id, v ->> 'externalId', v -> 'provider' ->> 'orgCode', v -> 'provider' ->> 'orgName',
        v_now, (v ->> 'sourceUpdatedAt')::date, v_source.source_url, p_run_id,
        jsonb_build_object('mappingVersion', v_run.mapping_version)
      );
      v_inserted := v_inserted + 1;
    else
      update public.activities
      set place_id = v_place_id, category_code = v ->> 'categoryCode', title = v ->> 'title',
          event_start_date = (v ->> 'eventStartDate')::date, event_end_date = (v ->> 'eventEndDate')::date,
          local_start_time = (v ->> 'localStartTime')::time, local_end_time = (v ->> 'localEndTime')::time,
          fee_label = v ->> 'feeLabel', fee_text = v ->> 'feeText', homepage_url = v ->> 'homepageUrl',
          organizer = v ->> 'organizer', active = true, updated_at = v_now
      where id = v_activity_id;
      update public.activity_sources
      set provider_org_code = v -> 'provider' ->> 'orgCode', provider_org_name = v -> 'provider' ->> 'orgName',
          fetched_at = v_now, source_updated_at = (v ->> 'sourceUpdatedAt')::date, last_seen_run_id = p_run_id,
          field_provenance = jsonb_build_object('mappingVersion', v_run.mapping_version)
      where activity_id = v_activity_id and source_id = v_source.id;
      v_updated := v_updated + 1;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated);
end;
$$;

-- 격리: 행 번호·사유·열 이름만 남긴다
create function public.ingest_quarantine(p_run_id uuid, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.data_sync_runs := private.require_running(p_run_id);
  v_count integer;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 5000 then
    perform private.fail('INVALID_INPUT', 'batch');
  end if;
  insert into public.data_quarantine (sync_run_id, external_id, row_number, reason_code, field)
  select v_run.id, x."externalId", x."row", x.reason, x.field
  from jsonb_to_recordset(p_items) as x("row" integer, reason text, field text, "externalId" text);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 실행 종료. p_status는 수집기가 판단한 결과(SUCCESS/PARTIAL/FAILED)
create function public.ingest_finish(p_run_id uuid, p_status text, p_counts jsonb, p_complete_snapshot boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.data_sync_runs := private.require_running(p_run_id);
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

-- 반경·기간·분류로 활동을 찾는다. 출처와 정보 품질을 함께 돌려준다. 검색 좌표는 저장·기록하지 않는다.
create function public.search_activities(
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
  ) r on true;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'truncated', v_total > jsonb_array_length(v_items),
    'sources', v_sources
  );
end;
$$;

-- 권한
revoke all on function private.require_running(uuid) from public, anon, authenticated;

revoke all on function
  public.ingest_begin(text, text, date, text),
  public.ingest_upsert(uuid, jsonb),
  public.ingest_quarantine(uuid, jsonb),
  public.ingest_finish(uuid, text, jsonb, boolean),
  public.search_activities(double precision, double precision, integer, date, date, text[], integer)
from public, anon, authenticated;

grant execute on function
  public.ingest_begin(text, text, date, text),
  public.ingest_upsert(uuid, jsonb),
  public.ingest_quarantine(uuid, jsonb),
  public.ingest_finish(uuid, text, jsonb, boolean)
to service_role;

grant execute on function
  public.search_activities(double precision, double precision, integer, date, date, text[], integer)
to authenticated;
