// 카테고리 오브젝트 일러스트. 직접 작성한 SVG(외부 이미지·사진 없음).
// 실제 장소 사진이 아니다. 사진 사용권이 확인되기 전까지 장소 썸네일을 대신한다.
import { useId } from 'react';

export type CategoryKey = 'walk' | 'craft' | 'cafe' | 'play' | 'event' | 'karaoke' | 'all';

export const CATEGORY_LABEL: Record<CategoryKey, string> = {
  walk: '산책',
  craft: '체험',
  cafe: '카페',
  play: '놀거리',
  event: '행사',
  karaoke: '노래방',
  all: '전체',
};

const Shadow = () => <ellipse cx="32" cy="57" rx="17" ry="3.2" fill="#000" opacity=".13" />;
const Hl = ({ x, y, rx, ry, r = -20 }: { x: number; y: number; rx: number; ry: number; r?: number }) => (
  <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#fff" opacity=".42" transform={`rotate(${r} ${x} ${y})`} />
);

function Walk({ i }: { i: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${i}c`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#9BE57E" />
          <stop offset=".6" stopColor="#3DB05A" />
          <stop offset="1" stopColor="#1F7F3E" />
        </radialGradient>
        <linearGradient id={`${i}t`} x1="0" x2="1">
          <stop offset="0" stopColor="#C28553" />
          <stop offset="1" stopColor="#83502C" />
        </linearGradient>
        <linearGradient id={`${i}g`} y1="0" y2="1">
          <stop offset="0" stopColor="#8EDB6F" />
          <stop offset="1" stopColor="#46A852" />
        </linearGradient>
      </defs>
      <Shadow />
      <ellipse cx="32" cy="53" rx="20" ry="5.5" fill={`url(#${i}g)`} />
      <rect x="29" y="33" width="6" height="20" rx="3" fill={`url(#${i}t)`} />
      <circle cx="22.5" cy="30" r="10.5" fill={`url(#${i}c)`} />
      <circle cx="41.5" cy="30" r="10.5" fill={`url(#${i}c)`} />
      <circle cx="32" cy="20" r="13" fill={`url(#${i}c)`} />
      <Hl x={26} y={14} rx={4.5} ry={2.6} />
    </>
  );
}

function Craft({ i }: { i: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${i}b`} cx=".35" cy=".35" r=".85">
          <stop offset="0" stopColor="#FFB98A" />
          <stop offset=".55" stopColor="#E4733F" />
          <stop offset="1" stopColor="#A9441C" />
        </radialGradient>
      </defs>
      <Shadow />
      <path d="M21 21c-7 11-6.5 26 3 31.5 5 2.6 11 2.6 16 0C49.5 47 50 32 43 21Z" fill={`url(#${i}b)`} />
      <path
        d="M18.6 37c8 3.4 18.8 3.4 26.8 0"
        stroke="#FFD9BD"
        strokeWidth="2.2"
        fill="none"
        opacity=".75"
        strokeLinecap="round"
      />
      <ellipse cx="32" cy="21" rx="12.5" ry="4" fill="#F08A55" />
      <ellipse cx="32" cy="21" rx="8.5" ry="2.4" fill="#7A2E10" />
      <Hl x={24} y={33} rx={2.6} ry={7} r={-12} />
    </>
  );
}

function Cafe({ i }: { i: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${i}c`} x1="0" x2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D9D1C6" />
        </linearGradient>
        <radialGradient id={`${i}k`} cx=".4" cy=".4" r=".7">
          <stop offset="0" stopColor="#C8915F" />
          <stop offset="1" stopColor="#6A3A1C" />
        </radialGradient>
      </defs>
      <Shadow />
      <ellipse cx="31" cy="51" rx="22" ry="5.4" fill="#D8CFC3" />
      <ellipse cx="31" cy="50" rx="18" ry="3.8" fill="#F3EEE8" />
      <path d="M46 31.5c8.5-1 8.5 11-1.5 11" stroke="#D2C9BD" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M15 27h32c0 15-4.5 22-16 22S15 42 15 27Z" fill={`url(#${i}c)`} />
      <ellipse cx="31" cy="27" rx="16" ry="4.2" fill={`url(#${i}k)`} />
      <ellipse cx="29" cy="26.6" rx="6" ry="1.6" fill="#E9C9A3" opacity=".8" />
      <path
        d="M25 18c-2-3 2-4 0-7M33 18c-2-3 2-4 0-7"
        stroke="#A8968A"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        opacity=".55"
      />
      <Hl x={20} y={35} rx={1.8} ry={6} r={-8} />
    </>
  );
}

function Play({ i }: { i: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${i}r`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FF9C9C" />
          <stop offset=".55" stopColor="#F03C3C" />
          <stop offset="1" stopColor="#B3161E" />
        </radialGradient>
        <linearGradient id={`${i}b`} y1="0" y2="1">
          <stop offset="0" stopColor="#3FD0DE" />
          <stop offset="1" stopColor="#14808F" />
        </linearGradient>
      </defs>
      <Shadow />
      <rect x="12" y="38" width="40" height="16" rx="7" fill={`url(#${i}b)`} />
      <ellipse cx="32" cy="40" rx="17" ry="4.5" fill="#6BE2EC" />
      <rect x="30" y="19" width="4" height="22" rx="2" fill="#2B3340" />
      <circle cx="45" cy="46" r="3" fill="#FFD43B" />
      <circle cx="19" cy="46" r="3" fill="#FFD43B" />
      <circle cx="32" cy="17" r="9.5" fill={`url(#${i}r)`} />
      <Hl x={28.5} y={13} rx={3.2} ry={2} />
    </>
  );
}

function Event({ i }: { i: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${i}t`} y1="0" y2="1">
          <stop offset="0" stopColor="#FFD36B" />
          <stop offset="1" stopColor="#E99A1E" />
        </linearGradient>
        <clipPath id={`${i}k`}>
          <path d="M9 27 32 11l23 16Z" />
        </clipPath>
      </defs>
      <Shadow />
      <rect x="14" y="27" width="3" height="28" rx="1.5" fill="#9C6A3A" />
      <rect x="47" y="27" width="3" height="28" rx="1.5" fill="#9C6A3A" />
      <g clipPath={`url(#${i}k)`}>
        <rect x="0" y="0" width="64" height="30" fill="#F04E4E" />
        <path d="M17 0h7L36 30h-7ZM33 0h7l12 30h-7ZM1 0h7l12 30h-7Z" fill="#FFF4EC" />
      </g>
      <path
        d="M9 27h46v3.5c-3.8 4-7.7 4-11.5 0-3.8 4-7.7 4-11.5 0-3.8 4-7.7 4-11.5 0-3.8 4-7.7 4-11.5 0Z"
        fill="#D93636"
      />
      <rect x="13" y="40" width="38" height="14" rx="3" fill={`url(#${i}t)`} />
      <circle cx="21" cy="40" r="3.5" fill="#FF7A59" />
      <circle cx="29" cy="39" r="3.5" fill="#7BCB5C" />
      <circle cx="37" cy="40" r="3.5" fill="#FFB84D" />
      <Hl x={22} y={20} rx={3} ry={1.6} r={-35} />
    </>
  );
}

function Karaoke({ i }: { i: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${i}h`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".55" stopColor="#C5CCD6" />
          <stop offset="1" stopColor="#7D8794" />
        </radialGradient>
        <linearGradient id={`${i}b`} x1="0" x2="1">
          <stop offset="0" stopColor="#46505F" />
          <stop offset="1" stopColor="#181D25" />
        </linearGradient>
      </defs>
      <Shadow />
      <path d="M26.5 30h11l-2.6 25h-5.8Z" fill={`url(#${i}b)`} />
      <rect x="25.5" y="28.5" width="13" height="4" rx="2" fill="#FF5A36" />
      <circle cx="32" cy="18.5" r="11" fill={`url(#${i}h)`} />
      <path d="M23 15.5h18M22 20.5h20M25 25h14M28 9.5v18M36 9.5v18" stroke="#8E98A5" strokeWidth="1" opacity=".55" />
      <Hl x={27.5} y={13} rx={3.4} ry={2} />
    </>
  );
}

function All() {
  return (
    <>
      <Shadow />
      <rect x="13" y="13" width="17" height="17" rx="5.5" fill="#FF7A59" />
      <rect x="34" y="13" width="17" height="17" rx="5.5" fill="#3DB05A" />
      <rect x="13" y="34" width="17" height="17" rx="5.5" fill="#33B7C6" />
      <rect x="34" y="34" width="17" height="17" rx="5.5" fill="#FFC23D" />
      <Hl x={19} y={17} rx={3} ry={1.6} />
      <Hl x={40} y={17} rx={3} ry={1.6} />
    </>
  );
}

const ART: Record<CategoryKey, (p: { i: string }) => React.JSX.Element> = {
  walk: Walk,
  craft: Craft,
  cafe: Cafe,
  play: Play,
  event: Event,
  karaoke: Karaoke,
  all: All,
};

export interface CategoryArtProps {
  category: CategoryKey;
  size?: number;
  /** 의미가 있을 때만. 보통 옆에 글자 라벨이 있으므로 장식으로 숨긴다. */
  label?: string;
}

export function CategoryArt({ category, size = 56, label }: CategoryArtProps) {
  const id = useId().replace(/:/g, '');
  const Art = ART[category];
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: label이 있으면 <title>을 넣고, 없으면 aria-hidden 장식이다
    <svg
      className="now-art"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      focusable="false"
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : true}
    >
      {label && <title>{label}</title>}
      <Art i={id} />
    </svg>
  );
}

/** 카테고리 색 타일 배경 + 일러스트 */
export function CategoryTile({
  category,
  size = 72,
  artSize,
  radius = 'tile',
}: {
  category: CategoryKey;
  size?: number;
  artSize?: number;
  radius?: 'tile' | 'md';
}) {
  return (
    <span
      className={`now-cat-tile now-cat-tile--${radius}`}
      style={{ width: size, height: size, background: `var(--now-tile-${category})` }}
    >
      <CategoryArt category={category} size={artSize ?? Math.round(size * 0.78)} />
    </span>
  );
}
