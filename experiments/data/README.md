# experiments/data — T02/T03 데이터 제공처 검증

정식 수집 파이프라인이 아니다. CSV 파서·시도 코드표는 T06에서 검토 후 `packages/providers`로 옮겼다(정식 코드는 그쪽). 제공처 계약 확인과 전국 커버리지 표본 조사용 스크립트다. 결과 해석은 `docs/15-provider-contracts.md`.

## 원칙

- 원본 데이터(CSV·API 응답)는 커밋하지 않는다. `results/`에는 집계값과 입력 파일 SHA-256만 둔다.
- 인증키는 환경 변수로만 읽는다. 키가 들어간 URL은 `redact()` 후에만 기록한다.
- 크롤링하지 않는다. 공식 API와 공식 파일 다운로드만 쓴다.

## 파일

| 파일                                                  | 내용                                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| `src/regions.ts`                                      | 시도 코드표(2026-07 기준 16개)와 주소 첫 어절 판별                    |
| `src/csv.ts`                                          | RFC 4180 CSV 파서                                                     |
| `src/coverage.ts`                                     | 표준데이터 시도별 집계(진행·예정, 90일, 좌표, 중복, 시각·요금 채움률) |
| `src/standard-coverage.ts`                            | 집계 CLI                                                              |
| `src/datagokr.ts`                                     | data.go.kr 응답 해석, 오류 코드별 실패 정책, 백오프, 키 지우기        |
| `src/live-sample.ts`                                  | TourAPI·상가정보 실호출 표본 CLI. **아직 실행하지 않음(키 없음)**     |
| `results/t03-festival.json`, `results/t03-event.json` | 2026-12-04 표준데이터 실측 집계                                       |

## 실행

```bash
pnpm --filter @now-exp/data test
pnpm --filter @now-exp/data typecheck
```

표준데이터 집계(공공데이터포털 데이터 페이지에서 CSV를 받은 뒤):

```bash
node src/standard-coverage.ts festival <전국문화축제표준데이터.csv> 2026-12-04 results/t03-festival.json
node src/standard-coverage.ts event <전국공연행사정보표준데이터.csv> 2026-12-04 results/t03-event.json
```

실호출 표본(키가 있을 때만. 없으면 종료 코드 3으로 멈춘다):

```bash
TOUR_API_KEY=<Decoding 키> COMMERCIAL_API_KEY=<Decoding 키> node src/live-sample.ts results/t03-live.json
```
호출량: TourAPI 약 290건(오퍼레이션별 일 1,000건 한도 안), 상가정보 32건.
