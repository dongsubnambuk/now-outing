// 프레임워크별 라우터를 공용 화면에 꽂는 얇은 어댑터. 화면 코드는 라우터를 모른다.
import { type ComponentType, createContext, type ReactNode, useContext } from 'react';

export interface NavLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export interface NavAdapter {
  Link: ComponentType<NavLinkProps>;
  navigate: (href: string) => void;
  back: () => void;
}

const NavContext = createContext<NavAdapter | null>(null);

export function NavProvider({ value, children }: { value: NavAdapter; children: ReactNode }) {
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavAdapter {
  const v = useContext(NavContext);
  if (!v) throw new Error('NavProvider가 없다');
  return v;
}

/** 지역 화면 URL 검색 상태. 각 프레임워크가 자기 방식으로 URL과 동기화한다 */
export interface RegionSearch {
  cat?: string;
  q?: string;
}

export function parseRegionSearch(input: Record<string, unknown>): RegionSearch {
  const cat = typeof input.cat === 'string' && input.cat ? input.cat : undefined;
  const q = typeof input.q === 'string' && input.q ? input.q.slice(0, 40) : undefined;
  return { cat, q };
}

export function regionSearchToString(s: RegionSearch): string {
  const p = new URLSearchParams();
  if (s.cat) p.set('cat', s.cat);
  if (s.q) p.set('q', s.q);
  const str = p.toString();
  return str ? `?${str}` : '';
}
