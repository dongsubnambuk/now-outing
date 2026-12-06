// 갤러리 전용 예시 데이터(fixture). 실제 장소·영업·가격 정보가 아니다.
// 시각은 UTC로 저장하고 화면에서 Asia/Seoul로 표시한다. 2026-12-05(토) 14:20 KST = 05:20Z.
import type { ParticipantView, PlaceView, PreferenceItem, ScheduleStep } from '../src/index.ts';

export const outing = {
  title: '토요일 성수 나들이',
  region: '성수동',
  start: '성수역 3번 출구',
  startAt: '2026-12-05T05:20:00Z',
  nowAt: '2026-12-05T05:20:00Z',
  endAt: '2026-12-05T12:30:00Z',
  people: 4,
  budgetPerPerson: 30000,
};

export const places: PlaceView[] = [
  {
    id: 'walk',
    name: '숲길 산책 코스',
    category: 'walk',
    kindLabel: '공원',
    travel: { mode: 'walk', seconds: 360 },
    status: { tone: 'ok', label: '상시 개방' },
    price: { kind: 'free' },
    staySeconds: 3600,
  },
  {
    id: 'clay',
    name: '도자기 원데이 공방',
    category: 'craft',
    travel: { mode: 'walk', seconds: 660 },
    status: { tone: 'ok', label: '영업 중 · 20:00 종료' },
    price: { kind: 'perPerson', krw: 18000 },
    staySeconds: 5400,
    notes: ['예약 필요 여부 확인 필요'],
  },
  {
    id: 'book',
    name: '독립서점 카페',
    category: 'cafe',
    travel: { mode: 'bus', seconds: 840 },
    status: { tone: 'ok', label: '영업 중 · 22:00 종료' },
    price: { kind: 'unknown' },
    staySeconds: 3600,
  },
  {
    id: 'arcade',
    name: '레트로 오락실',
    category: 'play',
    travel: { mode: 'walk', seconds: 540 },
    status: { tone: 'unknown', label: '운영시간 미확인' },
    price: { kind: 'unknown' },
    notes: ['가기 전에 운영 여부를 확인해 주세요'],
  },
  {
    id: 'market',
    name: '주말 야시장',
    category: 'event',
    kindLabel: '행사',
    travel: { mode: 'walk', seconds: 480 },
    status: { tone: 'event', label: '오늘 18:00–22:00' },
    price: { kind: 'perPerson', krw: 7000, approx: true },
    staySeconds: 5400,
  },
];

export const participants: ParticipantView[] = [
  { id: 'me', name: '나', host: true, state: 'done' },
  { id: 'p2', name: '지수', state: 'done' },
  { id: 'p3', name: '민호', state: 'choosing' },
  { id: 'p4', name: '서연', state: 'invited' },
];

export const liked: PreferenceItem[] = [
  { category: 'craft', label: '체험', count: 2 },
  { category: 'walk', label: '산책', count: 2 },
  { category: 'cafe', label: '카페', count: 1 },
  { category: 'event', label: '행사', count: 1 },
];
export const avoided: PreferenceItem = { category: 'karaoke', label: '노래방', count: 1 };

export const schedule: ScheduleStep[] = [
  { id: 's1', startLabel: '14:40', endLabel: '15:40', name: '숲길 산책 코스', travelLabel: '도보 6분', state: 'done' },
  {
    id: 's2',
    startLabel: '15:55',
    endLabel: '17:25',
    name: '도자기 원데이 공방',
    travelLabel: '도보 11분',
    state: 'current',
  },
  { id: 's3', startLabel: '17:40', endLabel: '18:40', name: '독립서점 카페', travelLabel: '버스 14분', state: 'next' },
  { id: 's4', startLabel: '19:00', endLabel: '20:30', name: '주말 야시장', travelLabel: '도보 8분', state: 'later' },
];
