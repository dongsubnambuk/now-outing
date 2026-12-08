# 07. API 및 실시간 계약

논리적 API `/api/v1` (정적 SPA + Supabase Edge 선택 시 실제 배포 경로는 `/functions/v1/api/...` 또는 승인된 프록시로 매핑). 공통 Zod 스키마 및 생성 타입. JWT Authorization, JSON, UTC ISO timestamps, KRW integer. 세션 mutation은 `expectedVersion` 및 `Idempotency-Key`를 요구. 인가/스키마/현재 상태를 서버에서 검증한다.

## 엔드포인트

| Method / path | 권한 | 주요 요청 → 응답 |
|---|---|---|
| POST `/sessions` | 익명 인증 | origin, finish, startsAt, endsAt, mode, maxMembers, budget → sessionId/version |
| GET `/sessions/{id}` | 멤버 | snapshot(상태, 버전, 공개 멤버, 집계, 활성 코스) |
| PATCH `/sessions/{id}` | 방장 | 공통 조건 + version → updated snapshot |
| POST `/sessions/{id}/invites` | 방장 | expiry → one-time returned link |
| POST `/invites/{token}/join` | 인증 | nickname → sessionId/version; 동일 유저 재입장 멱등 |
| DELETE `/sessions/{id}/members/me` | 멤버 | version → snapshot; 방장 이탈 정책 적용 |
| PUT `/sessions/{id}/preferences/me` | 멤버 | category scores/veto, submitted → own selections/version |
| PUT `/sessions/{id}/constraints/me` | 멤버 | individual end/budget/maxLeg → own constraints/version |
| POST `/sessions/{id}/ready` | 멤버 | ready bool → version |
| GET `/places` | 인증/제한된 공개 | lat,lon,radius,category,cursor → places, coverage, cursor |
| GET `/places/{id}` | 공개 허용 | place, source, activities, data quality |
| GET `/activities` | 인증 | region/radius/date/categories → discovery results |
| POST `/sessions/{id}/itineraries` | 방장 | version, start/destination → plan proposals, needsCheck, rejected summary |
| GET `/sessions/{id}/itineraries` | 멤버 | proposal list / active |
| POST `/itineraries/{id}/confirm` | 방장 | expectedVersion → active revision, version |
| POST `/sessions/{id}/start` | 방장 | expectedVersion → IN_PROGRESS |
| POST `/itineraries/{id}/stops/{stopId}/complete` | 방장 | version, actual end/expense(optional) → event/version |
| POST `/sessions/{id}/replan` | 방장 | version, currentOrigin, now, excluded IDs, spentByMember → proposal + diff |
| POST `/sessions/{id}/complete` | 방장 | version → COMPLETED |
| POST `/sessions/{id}/feedback` | 멤버 | rating, visitedCount, reason → accepted |
| POST `/sessions/{id}/cancel` | 방장 | version → CANCELLED |

외출방 상태: CREATED → WAITING/SELECTING → PLANNED → IN_PROGRESS → COMPLETED. CANCELLED/EXPIRED는 terminal. 혼자일 경우 대기 생략. 참여자 입장은 계획 확정 전만 허용(이미 참여한 사람의 재접속은 허용). 방장 이탈은 출시 초기에는 명시적으로 세션 취소/종료하거나 사전 지정한 다른 참여자에게 양도하도록 요구, 임의 양도 금지. 기획 후속 기능으로 권한 양도 UI를 넣지 않는다면 이탈 대신 취소 흐름 구현. 상태 변경은 유효 전이만 허용하고 진행 중 조건 변경은 기존 코스를 조용히 덮지 않는다.

현재 구현(T05, ADR-024): 세션 엔드포인트 일부는 Supabase PostgREST RPC(`/rest/v1/rpc/<함수>`)로 먼저 만들었다. `POST /sessions` → `create_session`, `GET /sessions/{id}` → `get_session_snapshot`, `POST /sessions/{id}/invites` → `create_invite`, `POST /invites/{token}/join` → `join_session`, `DELETE /sessions/{id}/members/me` → `leave_session`, `POST /sessions/{id}/cancel` → `cancel_session`. 응답 스키마는 `@now/contracts`의 `session-api.ts`. 오류는 HTTP 상태 + message 오류 코드이고 `{error:{...requestId}}` 봉투는 아직 없다(서버리스 API 계층에서 감싼다). 멱등 키는 HTTP 헤더가 아니라 `p_idempotency_key` 인자로 받는다.

T08 추가(ADR-030): `GET /invites/{token}` → `preview_invite`(참여 전 링크 상태. MEMBER·OPEN·FULL·EXPIRED·CLOSED·STARTED. 위치·참여자 이름 목록은 주지 않고 OPEN일 때만 방장 이름·시간·인원), `GET /me/sessions` → `list_my_sessions`(참여 중인 진행 중 외출방 최대 10개, 재입장용). 둘 다 로그인 사용자(익명 포함)만 부를 수 있다. 실시간 구독은 아직 없고 대기방은 15초마다 스냅샷을 다시 읽는다(T09에서 Realtime으로 바꾼다).

## JSON 계약 예시 (가상)

```json
{
  "origin": {"latitude": 35.5384, "longitude": 129.3114},
  "finish": {"type": "RETURN_TO_ORIGIN"},
  "startsAt": "2026-12-04T07:00:00Z",
  "endsAt": "2026-12-04T10:00:00Z",
  "transportMode": "CAR",
  "maxMembers": 4,
  "budgetPerPerson": 30000
}
```

응답 추천 구조: `sessionVersion`, `proposals[]`(id, revision, stops[], costUpperByMember, travelSeconds, returnAt, bufferSeconds, score, verifiedAt, expiresAt, warnings), `needsCheck[]`(activityId, missingFields[]), `reasonCodes[]`, `coverage`. 모든 제안은 확정 시 버전과 운영/경로 유효기간 재검증. 경로 API 사용 제한을 초과하면 확인 필요 결과로 전환. 탐색 중 응답을 멱등 키로 재사용하되 버전과 입력 동일 여부 확인.

오류 계약 `{"error":{"code":"VERSION_CONFLICT","message":"...","requestId":"...","details":{}}}`. 400/422 INVALID_INPUT, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND(비인가 자원 존재 노출 방지), 409 VERSION_CONFLICT/SESSION_FULL/INVALID_STATE, 410 INVITE_EXPIRED, 429 RATE_LIMITED, 502 PROVIDER_ERROR, 503 PROVIDER_UNAVAILABLE. 코스 없음은 정상 200 결과 빈 배열 + 사유. 민감한 원본 제공처 오류/키/스택은 응답 금지.

## 실시간 상태

Private topic `outing:{sessionId}`. 멤버십 RLS로 Broadcast/Presence 접근 제한. 쓰기 권위는 DB 트랜잭션/RPC; 클라이언트가 전송한 Broadcast를 업무 이벤트로 인정하지 않는다. DB commit 후 서버에서 최소 이벤트 전달. Presence는 UI 보조이며 실제 구성원 상태는 DB.

| 이벤트 | 공개 payload 예시 |
|---|---|
| MEMBER_JOINED / MEMBER_LEFT / MEMBER_READY | memberId, status |
| PREFERENCE_UPDATED / CONSTRAINT_UPDATED | changed=true (개별 민감 정보 없음) |
| ITINERARY_GENERATED / CONFIRMED / REPLANNED | itineraryId, revision |
| ACTIVITY_COMPLETED | stopId |
| SESSION_STARTED / COMPLETED / CANCELLED / EXPIRED | state |

공통 envelope: `eventId, sessionId, version, type, occurredAt, payload`. 새 버전 도착 시 query invalidate 후 GET snapshot. 중복/오래된 이벤트 무시; gap 또는 재접속이면 snapshot reload. 이벤트가 전달되지 않아도 DB 상태가 최종. 권한 취소/만료 시 채널 구독을 중단하고 데이터 삭제. 채널 정책과 토큰 갱신 후 재인가를 실제 다중 브라우저로 시험한다. 위치/선호 원문을 채널에 싣지 않는다.
