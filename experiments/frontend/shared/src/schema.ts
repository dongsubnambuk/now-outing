// mock API 응답의 런타임 스키마. 실험에서도 네트워크 응답은 검증한다(CLAUDE.md).
import { z } from 'zod';

export const categorySchema = z.enum(['walk', 'craft', 'cafe', 'play', 'event', 'karaoke']);
export type Category = z.infer<typeof categorySchema>;

export const priceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('free') }),
  z.object({ kind: z.literal('perPerson'), krw: z.number().int().nonnegative() }),
  z.object({ kind: z.literal('unknown') }),
]);

export const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: categorySchema,
  lat: z.number(),
  lng: z.number(),
  /** 도보 이동 시간(초). fixture 값이며 실제 경로 계산이 아니다 */
  walkSeconds: z.number().int().nonnegative(),
  price: priceSchema,
  status: z.enum(['open', 'closed', 'unknown']),
  source: z.object({ provider: z.literal('fixture'), externalId: z.string() }),
});
export type Place = z.infer<typeof placeSchema>;

export const regionSchema = z.object({
  id: z.string(),
  name: z.string(),
  center: z.object({ lat: z.number(), lng: z.number() }),
});
export type Region = z.infer<typeof regionSchema>;

export const regionsResponse = z.object({ regions: z.array(regionSchema), source: z.literal('fixture') });
export const placesResponse = z.object({
  region: regionSchema,
  places: z.array(placeSchema),
  source: z.literal('fixture'),
});

export const participantSchema = z.object({
  id: z.string(),
  name: z.string(),
  host: z.boolean(),
  state: z.enum(['done', 'choosing', 'invited']),
});

export const sessionSnapshotSchema = z.object({
  token: z.string(),
  title: z.string(),
  version: z.number().int().nonnegative(),
  participants: z.array(participantSchema),
  preferences: z.array(z.object({ category: categorySchema, count: z.number().int().nonnegative() })),
  courseId: z.string().nullable(),
});
export type SessionSnapshot = z.infer<typeof sessionSnapshotSchema>;

/** SSE 메시지. 서버가 매번 전체 스냅샷을 보낸다. 클라이언트는 version이 큰 것만 반영한다 */
export const sessionEventSchema = z.object({
  type: z.enum(['snapshot', 'join', 'preference', 'confirm']),
  sentAt: z.number(),
  snapshot: sessionSnapshotSchema,
});
export type SessionEvent = z.infer<typeof sessionEventSchema>;

export const courseSchema = z.object({
  id: z.string(),
  token: z.string(),
  title: z.string(),
  stops: z.array(
    z.object({ placeId: z.string(), name: z.string(), category: categorySchema, walkSeconds: z.number().int() }),
  ),
});
export type Course = z.infer<typeof courseSchema>;
