// 장소·행사 상세 시트(T07). 원천에 있는 값만 보여 주고, 없는 값은 '확인 필요'로 밝힌다(UR17, docs/02 '정보 미확인').
import { BottomSheet, formatDistance, Icon, Notice, SourceNote, Tag } from '@now/ui';
import type { ReactNode } from 'react';
import { EVENT_LABEL, type EventKind, PLACE_LABEL, type PlaceKind } from './categories.ts';
import {
  type EventItem,
  eventPeriod,
  eventStatusLabel,
  FEE_LABEL,
  monthDay,
  type PlaceItem,
  safeHttpUrl,
  seoulMonthDay,
} from './view.ts';

export type Detail = { kind: 'event'; item: EventItem } | { kind: 'place'; item: PlaceItem };

export function DetailSheet({ detail, today, onClose }: { detail: Detail | null; today: string; onClose: () => void }) {
  return (
    <BottomSheet
      open={detail !== null}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={detail ? (detail.kind === 'event' ? detail.item.title : detail.item.name) : ''}
      eyebrow={
        detail ? (
          <div className="detail__eyebrow">
            <Tag>
              {detail.kind === 'event'
                ? EVENT_LABEL[detail.item.categoryCode as EventKind]
                : (detail.item.categoryDetail ?? PLACE_LABEL[detail.item.categoryCode as PlaceKind])}
            </Tag>
          </div>
        ) : undefined
      }
    >
      {detail?.kind === 'event' && <EventBody e={detail.item} today={today} />}
      {detail?.kind === 'place' && <PlaceBody p={detail.item} />}
    </BottomSheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail__row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Unconfirmed({ children = '확인 필요' }: { children?: ReactNode }) {
  return (
    <span className="detail__unknown">
      <Icon name="alert" size={15} />
      {children}
    </span>
  );
}

/** 원천에 있는 시각만 쓴다. 없는 쪽은 채우지 않는다 */
function eventTime(start: string | null, end: string | null): string | null {
  if (start && end) return `${start} ~ ${end}`;
  if (start) return `${start} 시작`;
  if (end) return `${end}까지`;
  return null;
}

function EventBody({ e, today }: { e: EventItem; today: string }) {
  const home = safeHttpUrl(e.homepageUrl);
  const time = eventTime(e.localStartTime, e.localEndTime);
  return (
    <>
      <dl className="detail__list">
        <Row label="기간">
          {eventPeriod(e.eventStartDate, e.eventEndDate)}
          <span className="detail__sub">{eventStatusLabel(e.eventStartDate, e.eventEndDate, today)}</span>
        </Row>
        <Row label="시간">{time ? `${time} (원천 표기)` : <Unconfirmed>원천에 시간 정보가 없어요</Unconfirmed>}</Row>
        <Row label="장소">
          {e.place.name}
          {e.place.address && <span className="detail__sub">{e.place.address}</span>}
        </Row>
        <Row label="거리">{formatDistance(e.place.distanceM)} (길찾기 거리 아님)</Row>
        <Row label="요금">
          {FEE_LABEL[e.fee.label]}
          {e.fee.text && <span className="detail__sub">{e.fee.text}</span>}
          {e.fee.label !== 'FREE' && !e.fee.text && <Unconfirmed>금액 확인 필요</Unconfirmed>}
        </Row>
        <Row label="예약">
          <Unconfirmed />
        </Row>
        {e.organizer && <Row label="주최">{e.organizer}</Row>}
      </dl>
      {home && (
        <a
          className="now-btn now-btn--secondary now-btn--md now-btn--block"
          href={home}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="external" size={18} />
          행사 홈페이지 열기
        </a>
      )}
      <Notice tone="warn" compact>
        일정·요금은 주최 측 사정으로 바뀔 수 있어요. 가기 전에 홈페이지나 주최 측에서 확인해 주세요.
      </Notice>
      <SourceNote>
        {e.source.name}
        {e.source.providerOrg ? ` · 제공 ${e.source.providerOrg}` : ''}
        {e.source.dataAsOf ? ` · 원천 기준일 ${monthDay(e.source.dataAsOf)}` : ''} · {seoulMonthDay(e.source.fetchedAt)}{' '}
        수집.{' '}
        <a href={e.source.url} target="_blank" rel="noopener noreferrer">
          출처 보기
        </a>
      </SourceNote>
    </>
  );
}

function PlaceBody({ p }: { p: PlaceItem }) {
  return (
    <>
      <dl className="detail__list">
        <Row label="주소">
          {p.address ?? <Unconfirmed>원천에 주소가 없어요</Unconfirmed>}
          {p.floor && (
            <span className="detail__sub">{/^B/i.test(p.floor) ? `지하 ${p.floor.slice(1)}층` : `${p.floor}층`}</span>
          )}
        </Row>
        <Row label="거리">{formatDistance(p.distanceM)} (길찾기 거리 아님)</Row>
        <Row label="영업시간">
          <Unconfirmed />
        </Row>
        <Row label="가격">
          <Unconfirmed />
        </Row>
        <Row label="예약">
          <Unconfirmed />
        </Row>
      </dl>
      <Notice tone="warn" compact>
        {p.source.dataAsOf ? `${monthDay(p.source.dataAsOf)} 기준` : '원천 기준일'}에 영업 중으로 등록된 곳이에요. 지금
        열려 있는지, 가격은 얼마인지 원천에 정보가 없어요.
      </Notice>
      <SourceNote>
        {p.source.name} · {seoulMonthDay(p.source.fetchedAt)} 받음.{' '}
        <a href={p.source.url} target="_blank" rel="noopener noreferrer">
          출처 보기
        </a>
      </SourceNote>
    </>
  );
}
