// 24px 그리드, stroke 1.75, round cap. 직접 작성한 기하 도형 아이콘(외부 아이콘 세트 미사용).
import type { SVGProps } from 'react';

const paths = {
  pin: 'M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Z|c12,10,2.3',
  clock: 'c12,12,8.5|M12 7.5V12l3 2',
  walk: 'c13,4.5,1.6|M10.5 21l1.8-5.5-2.3-2.5.8-4.5 3.2 2.7 2.5.8M10.8 8.5 7.5 10l-1 3.5M14.5 15.5l1.5 5.5',
  bus: 'M7.5 3.5h9A2.5 2.5 0 0 1 19 6v11.5H5V6a2.5 2.5 0 0 1 2.5-2.5ZM5 11h14M8 20.5v-3M16 20.5v-3',
  users: 'c9,8.5,3|M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5|c16.5,9.5,2.4|M15.5 14.3c2.6-.3 4.6 1.3 5 4.2',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  chevronRight: 'm9 6 6 6-6 6',
  chevronDown: 'm6 9 6 6 6-6',
  back: 'M15 5 8 12l7 7',
  close: 'M6 6l12 12M18 6 6 18',
  map: 'm3.5 6.5 5.5-2.5 6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5ZM9 4v13.5M15 6.5V20',
  list: 'M8.5 6.5h12M8.5 12h12M8.5 17.5h12|c4.5,6.5,.9|c4.5,12,.9|c4.5,17.5,.9',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  qr: 'M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1ZM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 19.5h1M19.5 14v1',
  plus: 'M12 5v14M5 12h14',
  alert: 'M12 4 2.8 19.5h18.4ZM12 10v4.5M12 17.2v.3',
  lock: 'M7 10.5h10a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5.5a2 2 0 0 1 2-2ZM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4',
  wifiOff:
    'M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 5-2.6M14 9.9a10 10 0 0 1 5 2.6M2 9a14.5 14.5 0 0 1 4.5-2.8M11 5.6A14.5 14.5 0 0 1 22 9|c12,19.5,.6',
  locationOff:
    'M3 3l18 18M9.2 5A6.5 6.5 0 0 1 18.5 10c0 1.6-.7 3.4-1.7 5.1M14.6 17.8C13.2 19.6 12 21 12 21s-6.5-6.1-6.5-11c0-1 .2-1.9.6-2.8',
  search: 'c11,11,6.5|m16 16 4.5 4.5',
  locate: 'c12,12,6.5|c12,12,2|M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3',
  external:
    'M14 4.5h5.5V10M19.5 4.5 11 13M17.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4',
  sun: 'c12,12,4|M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
} as const;

export type IconName = keyof typeof paths;

function renderPart(part: string, i: number) {
  if (part.startsWith('c')) {
    const [cx, cy, r] = part.slice(1).split(',');
    return <circle key={i} cx={cx} cy={cy} r={r} />;
  }
  return <path key={i} d={part} />;
}

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  /** 의미가 있는 아이콘만 label을 준다. 없으면 장식으로 숨긴다. */
  label?: string;
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: label이 있으면 <title>을 넣고, 없으면 aria-hidden 장식이다
    <svg
      className={className ? `now-icon ${className}` : 'now-icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={label ? 'img' : undefined}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      {label && <title>{label}</title>}
      {paths[name].split('|').map(renderPart)}
    </svg>
  );
}
