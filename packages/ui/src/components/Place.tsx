import type { ReactNode } from 'react';
import { cx } from '../cx.ts';
import {
  formatDistance,
  formatDuration,
  formatMinutes,
  formatPrice,
  formatTravel,
  type Price,
  type TravelMode,
} from '../format.ts';
import { CATEGORY_LABEL, CategoryArt, type CategoryKey, CategoryTile } from './CategoryArt.tsx';
import { Icon } from './Icon.tsx';
import { Notice, StatusLine, type StatusTone } from './Status.tsx';

/** 화면 표시에 필요한 장소 정보. 상태 문구는 도메인 계층이 확인된 정보로 만든다(UI가 생성하지 않는다). */
export interface PlaceView {
  id: string;
  name: string;
  category: CategoryKey;
  /** 세부 분류 표시(공원, 체험 등). 없으면 카테고리 이름 */
  kindLabel?: string;
  /** 확인된 경로의 이동 시간. 경로가 없으면 생략하고 distanceM을 쓴다(이동 시간을 지어내지 않는다) */
  travel?: { mode: TravelMode; seconds: number };
  /** 기준점에서의 직선거리(m) */
  distanceM?: number;
  /** 이름 아래 한 줄(예: 행사가 열리는 장소) */
  subtitle?: string;
  status: { tone: StatusTone; label: string };
  price: Price;
  /** 머무는 시간(초). 모르면 생략 */
  staySeconds?: number;
  /** 확인이 필요한 사항 */
  notes?: string[];
}

export function CategoryButton({
  category,
  selected,
  onSelectedChange,
}: {
  category: CategoryKey;
  selected: boolean;
  onSelectedChange?: (next: boolean) => void;
}) {
  return (
    <button type="button" className="now-catbtn" aria-pressed={selected} onClick={() => onSelectedChange?.(!selected)}>
      <CategoryArt category={category} size={52} />
      {CATEGORY_LABEL[category]}
    </button>
  );
}

export function CategoryGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: 토글 버튼 묶음. fieldset은 legend와 기본 스타일이 필요해 role=group + aria-label을 쓴다
    <div className="now-catgrid" role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function AddToggle({
  added,
  placeName,
  onToggle,
}: {
  added: boolean;
  placeName: string;
  onToggle?: () => void;
}) {
  return (
    <button
      type="button"
      className="now-add"
      aria-pressed={added}
      aria-label={`${placeName} 코스에 담기`}
      onClick={onToggle}
    >
      <Icon name={added ? 'check' : 'plus'} size={20} />
    </button>
  );
}

const reach = (p: PlaceView): string | null =>
  p.travel
    ? formatTravel(p.travel.mode, p.travel.seconds)
    : p.distanceM !== undefined
      ? formatDistance(p.distanceM)
      : null;

const meta = (p: PlaceView) =>
  [reach(p), formatPrice(p.price), p.staySeconds ? formatDuration(p.staySeconds) : null].filter(Boolean).join(' · ');

/** 이름 글자. onOpen이 있으면 카드·행 전체를 누를 수 있는 버튼이 된다(가상 요소로 영역을 넓힌다) */
function OpenName({ name, onOpen }: { name: string; onOpen?: () => void }) {
  if (!onOpen) return <>{name}</>;
  return (
    <button type="button" className="now-stretch" onClick={onOpen}>
      {name}
    </button>
  );
}

/** 가로 스크롤용 카드(홈 '지금 갈 수 있어요') */
export function PlaceCard({
  place,
  headingLevel = 3,
  onOpen,
}: {
  place: PlaceView;
  headingLevel?: 2 | 3;
  onOpen?: () => void;
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className={cx('now-pcard', onOpen && 'now-pcard--open')}>
      <div className="now-pcard__thumb" style={{ background: `var(--now-tile-${place.category})` }}>
        <span className="now-pcard__kind">{place.kindLabel ?? CATEGORY_LABEL[place.category]}</span>
        <CategoryArt category={place.category} size={76} />
      </div>
      <div className="now-pcard__body">
        <H className="now-pcard__name">
          <OpenName name={place.name} onOpen={onOpen} />
        </H>
        {place.subtitle && <span className="now-pcard__sub">{place.subtitle}</span>}
        <span className="now-meta">{[reach(place), formatPrice(place.price)].filter(Boolean).join(' · ')}</span>
        <StatusLine tone={place.status.tone}>{place.status.label}</StatusLine>
      </div>
    </article>
  );
}

/** 목록 행(탐색 시트). added를 주면 오른쪽에 담기 버튼, onOpen을 주면 행 전체가 상세 열기 버튼 */
export function PlaceRow({
  place,
  added,
  onToggle,
  onOpen,
  headingLevel = 3,
}: {
  place: PlaceView;
  added?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className={cx('now-prow', onOpen && 'now-prow--open')}>
      <CategoryTile category={place.category} size={72} artSize={56} />
      <div className="now-prow__info">
        <H className="now-prow__name">
          <OpenName name={place.name} onOpen={onOpen} />
          <small>{place.kindLabel ?? CATEGORY_LABEL[place.category]}</small>
        </H>
        {place.subtitle && <span className="now-prow__sub">{place.subtitle}</span>}
        <StatusLine tone={place.status.tone}>{place.status.label}</StatusLine>
        <span className="now-meta">{meta(place)}</span>
        {place.notes?.map((n) => (
          <Notice key={n} tone="warn" compact>
            {n}
          </Notice>
        ))}
      </div>
      {added !== undefined && <AddToggle added={added} placeName={place.name} onToggle={onToggle} />}
      {onOpen && added === undefined && (
        <span className="now-prow__chev" aria-hidden="true">
          <Icon name="chevronRight" size={20} />
        </span>
      )}
    </article>
  );
}

/** 지도 핀: 장소명 대신 이동 시간(R-M3, R-C1). 지도 SDK와 무관한 표시 요소. */
export function MapPin({
  place,
  selected,
  onSelect,
}: {
  place: Pick<PlaceView, 'name' | 'category' | 'status'> & { travel: NonNullable<PlaceView['travel']> };
  selected?: boolean;
  onSelect?: () => void;
}) {
  return (
    <button
      type="button"
      className={cx('now-pin', selected && 'now-pin--selected', place.status.tone === 'unknown' && 'now-pin--unknown')}
      aria-pressed={selected}
      aria-label={`${place.name}, ${formatTravel(place.travel.mode, place.travel.seconds)}`}
      onClick={onSelect}
    >
      <span className="now-pin__art" style={{ background: `var(--now-tile-${place.category})` }}>
        <CategoryArt category={place.category} size={22} />
      </span>
      {formatMinutes(place.travel.seconds)}
    </button>
  );
}
