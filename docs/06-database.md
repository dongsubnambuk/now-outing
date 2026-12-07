# 06. 데이터베이스 설계 명세

PostgreSQL + PostGIS. 아래는 마이그레이션 작성용 계약이다. 실제 구현 범위는 문서 끝 '현재 구현'. PK는 UUID(공개 식별자 포함), FK와 인덱스 명시. 날짜 시간은 timestamptz/UTC, 지역 운영시간은 Asia/Seoul의 현지 규칙, 금액은 KRW integer(>=0), 거리 m, 시간 초. 저장 용량과 쿼리 계획 실측 후 물리 설계 확정.

```mermaid
erDiagram
 AUTH_USERS ||--|| PROFILES : owns
 PROFILES ||--o{ SESSION_MEMBERS : joins
 OUTING_SESSIONS ||--o{ SESSION_MEMBERS : contains
 OUTING_SESSIONS ||--o{ SESSION_INVITES : invites
 SESSION_MEMBERS ||--|| MEMBER_CONSTRAINTS : defines
 SESSION_MEMBERS ||--o{ MEMBER_PREFERENCES : chooses
 DATA_SOURCES ||--o{ PLACE_SOURCES : provides
 PLACES ||--o{ PLACE_SOURCES : maps
 PLACES ||--o{ ACTIVITIES : hosts
 ACTIVITIES ||--o{ AVAILABILITY_RULES : operates
 ACTIVITIES ||--o{ AVAILABILITY_EXCEPTIONS : overrides
 ACTIVITIES ||--o{ ACTIVITY_SOURCES : evidenced
 OUTING_SESSIONS ||--o{ ITINERARIES : plans
 ITINERARIES ||--o{ ITINERARY_STOPS : contains
 ACTIVITIES ||--o{ ITINERARY_STOPS : selected
 OUTING_SESSIONS ||--o{ OUTING_EVENTS : records
 SESSION_MEMBERS ||--o{ FEEDBACK : submits
 DATA_SOURCES ||--o{ DATA_SYNC_RUNS : tracks
 DATA_SYNC_RUNS ||--o{ DATA_QUARANTINE : rejects
```

## 테이블 계약

| 테이블 | 컬럼 및 제약 |
|---|---|
| profiles | id PK FK auth.users, nickname, created_at, updated_at. 별도 이메일 불필요 |
| outing_sessions | id, owner_id FK profiles, origin geography(point,4326), destination nullable geography, finish_type RETURN_TO_ORIGIN/FIXED/ANYWHERE, starts_at, ends_at, transport_mode WALK/CAR/TRANSIT, max_members 1..6, budget_per_person nullable, status, version bigint>=0, active_itinerary_id nullable, expires_at, created_at, updated_at. ends>starts |
| session_members | id, session_id, user_id, role OWNER/MEMBER, status JOINED/READY/LEFT, joined_at, left_at. UNIQUE(session_id,user_id), 활성 방장 1명 |
| session_invites | id, session_id, token_hash unique, expires_at, revoked_at, created_by, created_at. 원문 토큰 저장 금지 |
| member_constraints | member_id PK, budget_per_person nullable, end_at nullable, max_leg_travel_sec nullable, updated_at. null은 제한 없음 또는 상위 제한 상속(명시) |
| member_preferences | member_id, category_code, score 0..1, veto bool, submitted_at. PK(member_id,category_code) |
| data_sources | id, code unique, name, source_url, licence, allowed_use, attribution, retention_days nullable, sync_policy, last_reviewed_at |
| places | id, name, category_code, address nullable, location geography(Point,4326), region_code nullable, active bool, updated_at. GIST(location), index(category_code,active) |
| place_sources | id, place_id, source_id, external_id, source_updated_at nullable, fetched_at, source_url, metadata jsonb(허용된 필드만). UNIQUE(source_id,external_id) |
| activities | id, place_id, category_code, title, type PERMANENT/EVENT, event_start/end nullable, duration_sec nullable, duration_quality, price_min/max_krw nullable, price_scope PERSON/GROUP/UNKNOWN, reservation_requirement, active, updated_at. min<=max, end>=start |
| activity_sources | id, activity_id, source_id, external_id, fetched_at, source_updated_at, source_url, field_provenance jsonb. UNIQUE(source_id,external_id) |
| availability_rules | id, activity_id, weekday 0..6 nullable, local_open, local_last_entry nullable, local_close, end_day_offset 0..1, valid_from/to nullable, quality, source_id, verified_at. 행사 회차는 일자별 규칙 |
| availability_exceptions | id, activity_id, local_date, is_closed, local_open/last_entry/close nullable, source_id, verified_at. 휴일·임시 변경이 기본 규칙보다 우선 |
| itineraries | id, session_id, revision bigint, base_session_version, parent_id nullable, status PROPOSED/ACTIVE/SUPERSEDED/REJECTED, score, cost_summary jsonb, finish_at, generated_at, confirmed_at. ACTIVE 한 건 partial unique |
| itinerary_stops | id, itinerary_id, activity_id, sequence, arrival_at, begins_at, ends_at, planned_leg_sec, cost_upper_krw, evidence_snapshot jsonb(허용 데이터만). UNIQUE(itinerary_id,sequence), arrival<=begins<=ends |
| outing_events | id, session_id, version, actor_id nullable, event_type, target_stop_id nullable, payload jsonb, idempotency_key nullable, created_at. UNIQUE(session_id,version), 요청 중복 키 별도 scope unique |
| feedback | id, member_id, session_id, rating 1..5 nullable, visited_count, reason_code nullable, created_at. 세션/참여자당 1건 |
| data_sync_runs | id, source_id, status RUNNING/PARTIAL/SUCCESS/FAILED, cursor, counts jsonb, started_at, finished_at, error_code nullable |
| data_quarantine | id, sync_run_id, external_id nullable, reason_code, redacted_payload jsonb(허용 시), created_at |

추가 계약: completed activity는 과거 itinerary_stops를 지우지 않고 outing_events에 완료 기록. 재계산된 ACTIVE 코스는 남은 활동만 포함하며 UI에서 완료 기록과 합쳐 표시. 실제 소비는 참여자별 금액 또는 그룹 분담으로 이벤트에 기록, 접근 제어. 추후 비용 내역이 복잡해지면 별도 ledger 도입. active_itinerary_id는 동일 세션 소속을 보장하는 제약/검증 필요.

## RLS/트랜잭션

| 대상 | 정책 |
|---|---|
| profiles | 본인 읽기/수정, 참여자 표시 이름은 제한된 DTO로 제공 |
| sessions/members | 활성 구성원만 읽기(만료·탈퇴 정책 명시), 변경은 서버 RPC; 방장 권한 별도 확인 |
| preferences/constraints | 본인만 원본 접근, 집계 결과만 세션 API에서 공개. 기피/개인 예산 등의 민감한 세부값 무단 공개 금지 |
| invites | 원문은 발급 응답에서 1회 전달, 해시는 직접 조회 불가, 서버 교환만 허용 |
| places/activities | 공개 허용된 컬럼만 읽기, 서버 수집만 쓰기 |
| events/itineraries | 세션 구성원에게 제한된 DTO/이벤트, 쓰기 RPC로 통제 |
| data sources/sync/quarantine | 운영자/수집 worker만 변경, 공개 출처는 제한 조회 |

서비스 역할 키는 RLS를 우회하므로 일반 사용자 요청에서 쓰지 않는다. 권한 검증 후 필요한 트랜잭션을 좁은 RPC로 수행; SECURITY DEFINER를 사용한다면 고정 search_path, 최소 권한, 호출 권한 제한 및 입력/actor 검증. 직접 테이블 mutation 금지. 방장 변경/초대 수락/인원 제한/상태 변경 시 session row lock과 expectedVersion을 함께 검증. 같은 요청의 재전송은 멱등 처리. 데이터 변경과 이벤트/버전 증가를 같은 트랜잭션으로 저장.

## 조회 및 유지보수

공간 검색은 ST_DWithin(geography, geography, meters) 및 GIST. 경로 시간은 직선거리와 분리. 인덱스: session_members(user_id,status), itineraries(session_id,status), events(session_id,version), activities(place_id,active), source sync cursor, expiry. 실제 EXPLAIN ANALYZE와 relation size로 검증. 세션 데이터·정확 위치 삭제 정책은 09번 문서.

## 현재 구현 (T05, 2026-12-07)

마이그레이션 `supabase/migrations/`, 결정 ADR-024. 로컬 스택·CI에서 테스트했고, 호스팅 프로젝트(서울)에 2026-12-07 적용했다. 호스팅에서는 읽기 전용 권한 점검만 했다.

| 구분 | 내용 |
|---|---|
| 구현 테이블 | T05: profiles, outing_sessions, session_members, session_invites, outing_events, idempotency_keys(계약 외 추가: 생성 재전송 멱등). T06: data_sources, places, place_sources, activities, activity_sources, data_sync_runs, data_quarantine. T06b: 같은 테이블에 상시 장소(상가) 추가 |
| 계약과 다른 점 | `session_members.nickname` 추가(세션별 표시 이름). `outing_sessions.active_itinerary_id`는 itineraries와 함께 추가. `outing_events.target_stop_id`·`idempotency_key`는 진행 기능(T12)에서 추가 |
| 미구현 테이블 | member_constraints, member_preferences(T09), availability_rules·availability_exceptions(상시 장소 연동 때), itineraries, itinerary_stops(T10), feedback |
| T06 계약과 다른 점 | activities 기간은 `event_start_date`·`event_end_date`(date) + `local_start_time`·`local_end_time`(time), `fee_label`·`fee_text` 추가, `homepage_url`·`organizer` 추가. activity_sources에 `last_seen_run_id`·제공기관 추가. data_sync_runs에 `input_sha256`·`reference_date`·`mapping_version` 추가. data_quarantine은 `row_number`·`field`만 쓰고 `redacted_payload`는 비운다(ADR-025) |
| 쓰기 | public RPC만: `create_session`, `create_invite`, `join_session`, `leave_session`, `cancel_session`, 읽기용 `get_session_snapshot`. 수집은 service_role 전용 `ingest_begin`·`ingest_upsert`·`ingest_quarantine`·`ingest_finish`, 검색은 `search_activities` |
| 읽기 | 활성 참여자 RLS + 컬럼 grant(다른 사용자 auth ID 제외). 초대·멱등 키는 클라이언트 접근 없음 |
| T06b 변경 | `data_sources.entity`(ACTIVITY/PLACE), `places.category_detail`·`floor`·분류 check, `place_sources.last_seen_run_id`(장소 출처 행은 `source_url` null), 활성 부분 GIST 인덱스만 유지. RPC `ingest_place_upsert`, `search_places`. 행사 수집 RPC의 장소 출처 사용을 트리거로 차단(ADR-026) |
| T06c 변경 | `place_cache_cells`(격자 셀 상태 FETCHING/READY/FAILED·임대·TTL·LRU), `places.cache_cell_id`(셀 삭제 시 장소도 삭제), `provider_api_usage`(출처·날짜별 호출 수, Asia/Seoul), `place_cache_user_usage`(사용자·시간별 새 셀 수). 모두 RLS 켜고 클라이언트 권한 없음. service_role 전용 RPC `place_cache_claim`·`api_budget_take`·`place_cache_store`·`place_cache_fail`·`place_cache_evict`. `search_places` 출처 목록에 API 출처 포함(ADR-027) |
| T06d 변경 | 테이블 변경 없음. `std-festival`·`std-event` 출처 `sync_policy`를 `DAILY_API_FULL_SNAPSHOT`으로. 확장 `pg_cron`·`pg_net`, `private.invoke_events_sync()`(Vault 비밀 `events_sync_url`·`events_sync_secret`이 없으면 건너뜀, 주소는 `/functions/v1/events-sync`로 끝나야 함), cron 작업 `now-events-sync`(`17 18 * * *` UTC). 다시 받은 행사는 내용이 같아도 T06 `ingest_upsert`가 updated로 세고 확인 시각만 갱신한다(하루 약 200행)(ADR-028) |
| 검증 | `pnpm db:test` 104건(T05 43 + T06 21 + T06b 15 + T06c 캐시 13 + Edge 핸들러 6 + T06d 6), `pnpm db:lint`(plpgsql_check + advisors) |
| 미구현 운영 | 만료 상태 표시·보존 삭제 작업, 멱등 키 정리, Realtime 채널 권한 |
