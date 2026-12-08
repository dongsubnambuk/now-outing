// 테스트 전용 fixture(T07). 실데이터가 아니다. 단위 테스트와 e2e 네트워크 가로채기에서만 쓴다.
// 이름에 '테스트'를 넣어 화면 캡처에서도 실데이터로 오해하지 않게 한다.
import type { ActivitySearchResponse, PlacesNearbyResponse } from '@now/contracts';

const fetchedAt = '2026-12-07T18:17:00Z';

export const EVENTS_FIXTURE: ActivitySearchResponse = {
  items: [
    {
      activityId: '00000000-0000-4000-8000-000000000101',
      title: '테스트 겨울 빛 축제',
      categoryCode: 'FESTIVAL',
      eventStartDate: '2026-12-01',
      eventEndDate: '2026-12-31',
      localStartTime: '18:00',
      localEndTime: null,
      fee: { label: 'FREE', text: null },
      homepageUrl: 'https://example.org/festival',
      organizer: '테스트 주최',
      place: {
        placeId: '00000000-0000-4000-8000-000000000201',
        name: '테스트 광장',
        address: '서울특별시 마포구 테스트로 1',
        regionCode: '11',
        location: { latitude: 37.556, longitude: 126.922 },
        distanceM: 820,
      },
      source: {
        code: 'std-festival',
        name: '전국문화축제표준데이터',
        providerOrg: '테스트 제공 기관',
        dataAsOf: '2026-11-30',
        fetchedAt,
        attribution: '공공데이터포털 전국문화축제표준데이터(테스트)',
        url: 'https://www.data.go.kr/data/15013104/standard.do',
      },
      quality: { schedule: 'START_TIME_LISTED', price: 'LABEL_ONLY', reservation: 'UNKNOWN', coordinates: 'PROVIDER' },
    },
    {
      activityId: '00000000-0000-4000-8000-000000000102',
      title: '테스트 소극장 공연',
      categoryCode: 'PERFORMANCE_EVENT',
      eventStartDate: '2026-12-20',
      eventEndDate: '2026-12-20',
      localStartTime: null,
      localEndTime: null,
      fee: { label: 'PAID', text: '전석 2만원(원문 표기)' },
      homepageUrl: null,
      organizer: null,
      place: {
        placeId: '00000000-0000-4000-8000-000000000202',
        name: '테스트 소극장',
        address: null,
        regionCode: '11',
        location: { latitude: 37.55, longitude: 126.93 },
        distanceM: 12_400,
      },
      source: {
        code: 'std-event',
        name: '전국공연행사정보표준데이터',
        providerOrg: null,
        dataAsOf: null,
        fetchedAt,
        attribution: '공공데이터포털 전국공연행사정보표준데이터(테스트)',
        url: 'https://www.data.go.kr/data/15013106/standard.do',
      },
      quality: { schedule: 'DATE_ONLY', price: 'TEXT_ONLY', reservation: 'UNKNOWN', coordinates: 'PROVIDER' },
    },
  ],
  total: 2,
  truncated: false,
  sources: [
    { code: 'std-festival', name: '전국문화축제표준데이터', lastSuccessAt: fetchedAt, referenceDate: '2026-11-30' },
    { code: 'std-event', name: '전국공연행사정보표준데이터', lastSuccessAt: fetchedAt, referenceDate: null },
  ],
};

function place(
  n: number,
  name: string,
  categoryCode: PlacesNearbyResponse['items'][number]['categoryCode'],
  categoryDetail: string,
  distanceM: number,
  floor: string | null = null,
): PlacesNearbyResponse['items'][number] {
  return {
    placeId: `00000000-0000-4000-8000-${String(300 + n).padStart(12, '0')}`,
    name,
    categoryCode,
    categoryDetail,
    address: `서울특별시 마포구 테스트로 ${n}`,
    regionCode: '11',
    floor,
    location: { latitude: 37.5553 + n * 0.0003, longitude: 126.9175 },
    distanceM,
    source: {
      code: 'sbiz-store',
      name: '소상공인시장진흥공단 상가(상권)정보',
      dataAsOf: '2026-09-30',
      fetchedAt,
      attribution: '소상공인시장진흥공단 상가(상권)정보(테스트)',
      url: 'https://www.data.go.kr/data/15083033/fileData.do',
    },
    quality: {
      hours: 'UNKNOWN',
      price: 'UNKNOWN',
      reservation: 'UNKNOWN',
      openStatus: 'REGISTERED_AT_SOURCE_DATE',
      coordinates: 'PROVIDER',
    },
  };
}

export const PLACES_FIXTURE: PlacesNearbyResponse = {
  items: [
    place(1, '테스트 로스터리', 'CAFE', '카페', 120, '1'),
    place(2, '테스트 베이커리', 'BAKERY_DESSERT', '빵/도넛', 260),
    place(3, '테스트 국수집', 'RESTAURANT', '국수/칼국수', 430, 'B1'),
    place(4, '테스트 보드게임 카페', 'ENTERTAINMENT', '보드게임 카페', 610, '2'),
    place(5, '테스트 클라이밍', 'SPORTS_LEISURE', '실내 클라이밍', 880),
  ],
  total: 5,
  totalCapped: false,
  truncated: false,
  sources: [
    {
      code: 'sbiz-store',
      name: '소상공인시장진흥공단 상가(상권)정보',
      lastSuccessAt: fetchedAt,
      referenceDate: '2026-09-30',
    },
  ],
  coverage: { status: 'COMPLETE', reasons: [] },
};

export const EMPTY_PLACES: PlacesNearbyResponse = { ...PLACES_FIXTURE, items: [], total: 0 };
export const EMPTY_EVENTS: ActivitySearchResponse = { ...EVENTS_FIXTURE, items: [], total: 0 };
