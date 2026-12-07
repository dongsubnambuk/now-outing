-- T06d 표준데이터(축제·공연행사) API 일일 동기화(ADR-028).
-- 수집 RPC·테이블은 T06 그대로 쓴다. 여기서는 출처 정책 표기와 하루 1회 호출 일정만 더한다.
-- 일정: pg_cron이 매일 03:17(Asia/Seoul) private.invoke_events_sync()를 실행한다. 이 함수는 Vault 비밀
--   events_sync_url(Edge Function events-sync 주소), events_sync_secret(호출 비밀)을 읽어 pg_net으로 POST 한다.
--   비밀이 없으면 아무것도 하지 않는다(로컬·CI·비밀 등록 전 호스팅). 비밀 값은 마이그레이션에 넣지 않는다.

update public.data_sources
set sync_policy = 'DAILY_API_FULL_SNAPSHOT', last_reviewed_at = '2026-12-07'
where code in ('std-festival', 'std-event');

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create function private.invoke_events_sync()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
  v_request_id bigint;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'events_sync_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'events_sync_secret';
  if v_url is null or v_secret is null then
    raise notice 'events-sync: vault 비밀 없음, 건너뜀';
    return null;
  end if;
  if v_url !~ '^https?://[^ ]+/functions/v1/events-sync$' then
    raise notice 'events-sync: 주소 형식 오류, 건너뜀';
    return null;
  end if;
  select net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 150000
  ) into v_request_id;
  return v_request_id;
end;
$$;

revoke all on function private.invoke_events_sync() from public, anon, authenticated;

-- 18:17 UTC = 03:17 Asia/Seoul. 같은 이름이면 덮어쓴다
select cron.schedule('now-events-sync', '17 18 * * *', 'select private.invoke_events_sync()');
