// mock API 클라이언트. 응답은 zod로 검증한다. 서버/브라우저 양쪽에서 같은 코드를 쓴다.
import { queryOptions } from '@tanstack/react-query';
import { courseSchema, placesResponse, regionsResponse, sessionSnapshotSchema } from './schema.ts';

let base = 'http://127.0.0.1:4300';

/** 앱 진입점(서버·브라우저)에서 한 번 호출. 기본값은 로컬 mock 서버 */
export function configureApi(url: string) {
  base = url.replace(/\/$/, '');
}
export const apiBase = () => base;

async function getJson(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${base}${path}`, init);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
  return res.json();
}

export const fetchRegions = async () => regionsResponse.parse(await getJson('/api/regions')).regions;
export const fetchPlaces = async (region: string) =>
  placesResponse.parse(await getJson(`/api/regions/${region}/places`));
export const fetchActivities = async (region: string) =>
  placesResponse.parse(await getJson(`/api/regions/${region}/activities`));
export const fetchSession = async (token: string) =>
  sessionSnapshotSchema.parse(await getJson(`/api/sessions/${token}`));
export const fetchCourse = async (id: string) => courseSchema.parse(await getJson(`/api/courses/${id}`));

export async function createCourse(token: string) {
  const json = await getJson('/api/courses', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  return courseSchema.parse(json);
}

const STALE = 60_000;

export const regionsQuery = () => queryOptions({ queryKey: ['regions'], queryFn: fetchRegions, staleTime: STALE });
export const placesQuery = (region: string) =>
  queryOptions({ queryKey: ['places', region], queryFn: () => fetchPlaces(region), staleTime: STALE });
export const activitiesQuery = (region: string) =>
  queryOptions({ queryKey: ['activities', region], queryFn: () => fetchActivities(region), staleTime: STALE });
export const courseQuery = (id: string) =>
  queryOptions({ queryKey: ['course', id], queryFn: () => fetchCourse(id), staleTime: STALE });
