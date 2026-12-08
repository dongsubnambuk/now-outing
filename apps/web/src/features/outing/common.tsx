// 외출방 화면 공용: 오류 문구, 조건 표시, 1분 시계.
import { formatKRW, Tag } from '@now/ui';
import { useEffect, useState } from 'react';
import { isOutingError, type OutingErrorCode, type OutingFinish, type OutingTransport } from './api.ts';

export const TRANSPORT_LABEL: Record<OutingTransport, string> = {
  WALK: '걸어서',
  TRANSIT: '대중교통',
  CAR: '자동차',
};

export const FINISH_LABEL: Record<OutingFinish | 'FIXED', string> = {
  RETURN_TO_ORIGIN: '출발한 곳으로 돌아와요',
  ANYWHERE: '아무 데서나 끝내요',
  FIXED: '정한 곳에서 끝내요',
};

/** 태그용 짧은 이름 */
const FINISH_SHORT: Record<OutingFinish | 'FIXED', string> = {
  RETURN_TO_ORIGIN: '출발지로 돌아옴',
  ANYWHERE: '아무 데서나 끝',
  FIXED: '도착지 정함',
};

const ERROR_TEXT: Record<OutingErrorCode, string> = {
  NOT_CONFIGURED: '서비스 연결 설정이 없어요. 개발 환경 설정을 확인해 주세요.',
  NETWORK: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  SERVER: '잠시 문제가 생겼어요. 조금 뒤에 다시 시도해 주세요.',
  INVALID_RESPONSE: '받은 정보를 확인하지 못했어요. 조금 뒤에 다시 시도해 주세요.',
  UNAUTHENTICATED: '접속을 준비하지 못했어요. 새로고침한 뒤 다시 시도해 주세요.',
  FORBIDDEN: '이 외출방에서 할 수 없는 일이에요.',
  NOT_FOUND: '외출방을 찾을 수 없어요.',
  VERSION_CONFLICT: '그사이 외출방이 바뀌었어요. 최신 상태를 불러왔으니 다시 눌러 주세요.',
  SESSION_FULL: '자리가 다 찼어요.',
  INVALID_STATE: '지금 상태에서는 할 수 없어요. 최신 상태를 불러왔어요.',
  INVITE_EXPIRED: '초대 링크가 만료됐어요.',
  RATE_LIMITED: '외출방을 짧은 시간에 너무 많이 만들었어요. 1시간쯤 뒤에 다시 시도해 주세요.',
  INVALID_INPUT: '입력한 조건을 다시 확인해 주세요.',
  PROVIDER_ERROR: '잠시 문제가 생겼어요. 조금 뒤에 다시 시도해 주세요.',
  PROVIDER_UNAVAILABLE: '잠시 문제가 생겼어요. 조금 뒤에 다시 시도해 주세요.',
};

export function outingErrorText(e: unknown): string {
  return isOutingError(e) ? ERROR_TEXT[e.code] : ERROR_TEXT.SERVER;
}

/** 조건 태그(인원·예산·이동·끝내는 곳). 확인한 값만 보여 준다 */
export function OutingTags({
  maxMembers,
  budgetPerPerson,
  transportMode,
  finishType,
}: {
  maxMembers: number;
  budgetPerPerson: number | null;
  transportMode: OutingTransport;
  finishType: OutingFinish | 'FIXED';
}) {
  return (
    <>
      <Tag icon="users">{maxMembers === 1 ? '혼자' : `최대 ${maxMembers}명`}</Tag>
      <Tag>{budgetPerPerson === null ? '예산 안 정함' : `1인 ${formatKRW(budgetPerPerson)}`}</Tag>
      <Tag icon={transportMode === 'TRANSIT' ? 'bus' : 'walk'}>{TRANSPORT_LABEL[transportMode]}</Tag>
      <Tag icon="pin">{FINISH_SHORT[finishType]}</Tag>
    </>
  );
}

/** 분 단위로 바뀌는 현재 시각. 남은 시간·선택지 계산용 */
export function useNow(stepMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), stepMs);
    return () => clearInterval(t);
  }, [stepMs]);
  return now;
}
