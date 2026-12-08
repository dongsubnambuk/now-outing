// 현재 위치(브라우저 Geolocation)와 마지막 지역 기억.
// - 권한 요청 전에 화면이 이유를 설명한다(docs/02). 이 함수는 버튼을 누른 뒤에만 부른다.
// - 좌표는 곧바로 소수 3자리로 줄인다(hereOrigin). 정확한 값은 저장·전송하지 않는다.
// - 기억하는 것은 직접 고른 시군구 코드뿐이다(이 기기 localStorage). 현재 위치는 기억하지 않는다.
import { getSigungu, hereOrigin, type SearchOrigin } from '@now/domain';

export type LocateFailure = 'UNSUPPORTED' | 'INSECURE' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'OUTSIDE';
export type LocateResult = { ok: true; origin: SearchOrigin } | { ok: false; reason: LocateFailure };

export const LOCATE_MESSAGE: Record<LocateFailure, string> = {
  UNSUPPORTED: '이 브라우저는 위치를 알려 주지 않아요. 지역을 직접 골라 주세요.',
  INSECURE: '보안 연결(https)에서만 현재 위치를 쓸 수 있어요. 지역을 직접 골라 주세요.',
  DENIED: '위치 권한이 꺼져 있어요. 브라우저 설정에서 허용하거나 지역을 직접 골라 주세요.',
  UNAVAILABLE: '지금은 위치를 찾지 못했어요. 다시 시도하거나 지역을 직접 골라 주세요.',
  TIMEOUT: '위치를 찾는 데 시간이 너무 걸려요. 다시 시도하거나 지역을 직접 골라 주세요.',
  OUTSIDE: '서비스 지역(대한민국) 밖 위치예요. 지역을 직접 골라 주세요.',
};

export function locate(geo: Geolocation | undefined = globalThis.navigator?.geolocation): Promise<LocateResult> {
  if (!geo) return Promise.resolve({ ok: false, reason: 'UNSUPPORTED' });
  if (globalThis.isSecureContext === false) return Promise.resolve({ ok: false, reason: 'INSECURE' });
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (pos) => {
        const o = hereOrigin(pos.coords.latitude, pos.coords.longitude);
        resolve(o ? { ok: true, origin: o } : { ok: false, reason: 'OUTSIDE' });
      },
      (err) => {
        // 1 PERMISSION_DENIED, 2 POSITION_UNAVAILABLE, 3 TIMEOUT
        resolve({ ok: false, reason: err.code === 1 ? 'DENIED' : err.code === 3 ? 'TIMEOUT' : 'UNAVAILABLE' });
      },
      // 정밀 위치는 필요 없다(반경 수백 m 검색). 5분 안 캐시 허용
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  });
}

const LAST_AREA_KEY = 'now.lastArea';

/** 저장소를 못 쓰면(사생활 모드 등) 조용히 null */
export function readLastArea(): string | null {
  try {
    const v = globalThis.localStorage?.getItem(LAST_AREA_KEY) ?? null;
    return v && getSigungu(v) ? v : null;
  } catch {
    return null;
  }
}

export function writeLastArea(code: string): void {
  try {
    globalThis.localStorage?.setItem(LAST_AREA_KEY, code);
  } catch {
    // 기억하지 못해도 동작에는 문제가 없다
  }
}
