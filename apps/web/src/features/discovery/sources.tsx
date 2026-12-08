// 출처·기준일, 장소 캐시 범위(PARTIAL) 안내
import type { PlacesNearbyResponse } from '@now/contracts';
import { Notice, SourceNote } from '@now/ui';
import { monthDay, seoulMonthDay } from './view.ts';

const COVERAGE_REASON: Record<PlacesNearbyResponse['coverage']['reasons'][number], string> = {
  DAILY_LIMIT: '오늘 조회 한도를 다 써서',
  USER_LIMIT: '짧은 시간에 많이 찾아서',
  PROVIDER_ERROR: '상가 정보 서버가 응답하지 않아서',
  PROVIDER_NOT_CONFIGURED: '상가 정보 연결 설정이 없어서',
  RADIUS_TOO_LARGE: '범위가 넓어서',
  IN_PROGRESS: '다른 요청이 같은 지역을 불러오는 중이라',
};

export function CoverageNotice({ coverage }: { coverage: PlacesNearbyResponse['coverage'] }) {
  if (coverage.status === 'COMPLETE') return null;
  const why = coverage.reasons.map((r) => COVERAGE_REASON[r]).join(', ');
  return (
    <Notice tone="warn" compact>
      {why ? `${why} ` : ''}일부 지역의 가게만 보여요. 잠시 뒤 다시 열면 더 채워질 수 있어요.
    </Notice>
  );
}

export function PlaceSources({ sources }: { sources: PlacesNearbyResponse['sources'] }) {
  const s = sources[0];
  if (!s) return null;
  return (
    <SourceNote>
      가게: {s.name}
      {s.referenceDate ? ` · ${monthDay(s.referenceDate)} 기준` : ''}
      {s.lastSuccessAt ? ` · ${seoulMonthDay(s.lastSuccessAt)} 받음` : ''}. 영업시간·가격은 원천에 없어요.
    </SourceNote>
  );
}
