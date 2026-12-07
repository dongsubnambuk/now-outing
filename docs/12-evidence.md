# 12. 조사 근거와 현재 상태

기준일 2026-12-04. 외부 링크는 원문 확인용. 최신 패키지 및 요금/정책은 실제 개발 시점 재확인.

## 공식 출처

| 주제 | 출처 |
|---|---|
| React 앱 생성 선택지 | https://react.dev/learn/creating-a-react-app / https://react.dev/learn/build-a-react-app-from-scratch |
| Vite 8, Node 요구조건 | https://vite.dev/blog/announcing-vite8 |
| TanStack Start 안정 버전(2026-10-13) | https://tanstack.com/blog/tanstack-start-1-0 |
| Start SPA 및 서버 기능 | https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode / https://tanstack.com/start/latest/docs/framework/react/guide/server-functions |
| Next App Router RSC | https://nextjs.org/docs/app/getting-started/server-and-client-components |
| Next 배포 | https://nextjs.org/docs/app/getting-started/deploying |
| Claude Code 프로젝트 지침 | https://code.claude.com/docs/en/overview |
| Supabase 익명 인증 | https://supabase.com/docs/guides/auth/auth-anonymous |
| Supabase Realtime 권한 | https://supabase.com/docs/guides/realtime/authorization |
| Edge 인증 | https://supabase.com/docs/guides/functions/auth |
| Supabase 요금 | https://supabase.com/pricing / https://supabase.com/docs/guides/realtime/pricing |
| PostGIS 반경 검색 | https://postgis.net/docs/ST_DWithin.html |
| TourAPI | https://www.data.go.kr/data/15101578/openapi.do |
| 상가정보 | https://www.data.go.kr/data/15012005/openapi.do |
| 축제 | https://www.data.go.kr/data/15013104/standard.do |
| 행사 | https://www.data.go.kr/data/15013106/standard.do |
| TMAP 지도·경로 상품 | https://www.tmapmobility.com/service/corporate/api |
| TMAP 약관 | https://tmapapi.tmapmobility.com/terms.html |
| TMAP 대중교통 경로/약관 | https://transit.tmapmobility.com/docs/routes / https://transit.tmapmobility.com/terms |

## 확인 상태

| 항목 | 상태 |
|---|---|
| React/Vite/Start/Next 기능 | 공식 문서 확인 |
| 브라우저/번들/빌드 실측 비교 | 실측 완료(2026-12-04, T01). docs/03 'T01 실측 결과' |
| 전국 공공데이터 공급처 | 공식 매뉴얼로 오퍼레이션·필드·한도·오류코드 확인(2026-12-04, docs/15). 표준데이터 2종은 파일로 실측. TourAPI·상가 인증키 실호출은 미실행 |
| 광역자치단체 수 | 2026-07-01 통합으로 16개(상가 OpenAPI 활용가이드 2026-07 코드표). ADR-022 승인(2026-12-06) |
| 축제/행사 표준 주기 | 포털 현재 분기 표기. 이전 문서의 월 단위 표현 대신 최신 표기 적용 |
| 상가정보 | 공식 데이터 설명/전국 제공 확인, 영업시간·가격 보장 아님 |
| 지도/경로 권한/비용/지역별 정확성 | 약관의 무료 한도·24시간 저장 제한 확인(docs/15). 유료 단가·타 지도 결합 조항·가입/실호출 미확인 |
| 이전 PoC | v0.2 ZIP, 원래 기록 32개 테스트 통과, mock 및 공개 축제 2건. 이번 패키지 재실행 결과는 PROGRESS 참조 |
| 실제 사용자 수요/품질/시간 절감 | 미측정 |
| 실제 서비스 코드/DB/배포 | 이번에는 작성/생성하지 않음 |

기존 대화의 시장 및 경쟁 서비스 조사, 트렌드 설문은 기획 배경이다. 이번 문서에서는 공식 기술문서 기반 기능 비교를 우선하며 설문 숫자를 성능/수요 증거로 재사용하지 않는다.
