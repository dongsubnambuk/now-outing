// D1 디자인 방향 비교용 공통 fixture.
// 모든 장소·시간·가격은 예시 데이터다. 실제 장소나 실시간 정보가 아니다.
// 두 방향(A/B)은 반드시 이 파일의 같은 콘텐츠를 렌더링한다.
window.NOW_FIXTURE = {
  isFixture: true,
  now: "14:20",
  outing: {
    title: "토요일 성수 나들이",
    region: "서울 성동구 성수동",
    start: "성수역 3번 출구",
    endAt: "21:30",
    remaining: "7시간 10분",
    people: 4,
    budgetPerPerson: 30000,
    modes: ["도보", "대중교통"],
  },
  participants: [
    { name: "나", host: true, state: "done", label: "선택 완료" },
    { name: "지수", state: "done", label: "선택 완료" },
    { name: "민호", state: "choosing", label: "고르는 중" },
    { name: "서연", state: "invited", label: "링크 아직 안 열어봄" },
  ],
  invite: { expiresIn: "23시간", url: "now.example/j/••••" },
  candidates: [
    { id: "walk", name: "숲길 산책 코스", kind: "공원", travel: "도보 6분", status: "상시 개방", statusTone: "ok", price: "무료", duration: "60분", source: "공공데이터 · 11월 기준" },
    { id: "clay", name: "도자기 원데이 공방", kind: "체험", travel: "도보 11분", status: "영업 중 · 20:00 종료", statusTone: "ok", price: "1인 18,000원", duration: "90분", note: "예약 필요 여부 확인 필요", source: "공공데이터 · 11월 기준" },
    { id: "book", name: "독립서점 카페", kind: "카페", travel: "버스 14분", status: "영업 중 · 22:00 종료", statusTone: "ok", price: "가격 미확인", duration: "60분", source: "상가정보 · 10월 기준" },
    { id: "arcade", name: "레트로 오락실", kind: "놀거리", travel: "도보 9분", status: "운영시간 미확인", statusTone: "unknown", price: "가격 미확인", duration: "—", source: "상가정보 · 10월 기준" },
    { id: "market", name: "주말 야시장", kind: "행사", travel: "도보 8분", status: "오늘 18:00–22:00", statusTone: "event", price: "1인 약 7,000원", duration: "90분", source: "축제 표준데이터 · 4분기" },
  ],
  preferences: {
    liked: [ { kind: "체험", count: 2 }, { kind: "산책", count: 2 }, { kind: "카페", count: 1 }, { kind: "행사", count: 1 } ],
    avoided: [ { kind: "노래방", count: 1 } ],
    submitted: 2, total: 4,
  },
  plan: {
    name: "코스 A",
    cost: "1인 25,000원 + 가격 미확인 1곳",
    slack: "45분",
    steps: [
      { at: "14:40", end: "15:40", name: "숲길 산책 코스", travelIn: "도보 6분", state: "done" },
      { at: "15:55", end: "17:25", name: "도자기 원데이 공방", travelIn: "도보 11분", state: "current" },
      { at: "17:40", end: "18:40", name: "독립서점 카페", travelIn: "버스 14분", state: "next" },
      { at: "19:00", end: "20:30", name: "주말 야시장", travelIn: "도보 8분", state: "later" },
    ],
  },
  active: { now: "17:05", delay: "25분" },
  replan: {
    reason: "공방이 25분 늦게 끝날 것 같아요",
    before: { endAt: "20:30", slack: "45분", cost: "25,000원 + 미확인 1곳" },
    keep: { label: "그대로 진행", endAt: "20:55", slack: "20분", cost: "25,000원 + 미확인 1곳", warn: "21:30까지 여유가 20분뿐이에요" },
    change: { label: "서점 카페 빼기", endAt: "19:30", slack: "1시간 45분", cost: "25,000원 (미확인 없음)" },
  },
};
