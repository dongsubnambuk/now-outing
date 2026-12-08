// 기준 위치 고르기 시트(T07). 현재 위치(권한 요청 전 이유 설명) 또는 시군구 직접 선택.
// 레퍼런스: R-H4(지역 선택 헤더), R-M1·R-M2("위치 정보 없음 / 내 위치 / 변경"), R2-W3(딤 바텀시트).
import {
  type SearchOrigin,
  SIDO_LIST,
  SIGUNGU_DATA_AS_OF,
  type Sigungu,
  searchSigungu,
  sidoOf,
  sigunguOfSido,
} from '@now/domain';
import { BottomSheet, Button, Chip, ChipGroup, Notice } from '@now/ui';
import { useId, useState } from 'react';
import { LOCATE_MESSAGE, type LocateFailure, locate } from './location.ts';

export interface LocationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: SearchOrigin | null;
  onPick: (origin: SearchOrigin) => void;
}

const [asY, asM, asD] = SIGUNGU_DATA_AS_OF.split('-').map(Number);
const dataYearMonthDay = `${asY}년 ${asM}월 ${asD}일`;

export function LocationSheet({ open, onOpenChange, current, onPick }: LocationSheetProps) {
  const currentArea = current?.kind === 'area' ? current.code : null;
  const [sido, setSido] = useState(() => (currentArea ? (sidoOf(currentArea)?.code ?? '11') : '11'));
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [failure, setFailure] = useState<LocateFailure | null>(null);
  const searchId = useId();
  const results = query.trim() ? searchSigungu(query, 30) : null;

  const pickArea = (s: Sigungu) => {
    setQuery('');
    onPick({ kind: 'area', code: s.code });
    onOpenChange(false);
  };

  const locateHere = async () => {
    setFailure(null);
    setLocating(true);
    const r = await locate();
    setLocating(false);
    if (r.ok) {
      onPick(r.origin);
      onOpenChange(false);
    } else {
      setFailure(r.reason);
    }
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="어디 근처에서 찾을까요?">
      <div className="loc">
        <div className="loc__here">
          <Button variant="secondary" icon="locate" block loading={locating} onClick={locateHere}>
            {locating ? '위치 찾는 중…' : '현재 위치로 찾기'}
          </Button>
          <p className="loc__why">위치는 주변을 찾을 때만 써요. 약 100m 단위로 줄여 쓰고 저장하지 않아요.</p>
          {failure && (
            <div role="alert">
              <Notice tone="warn" compact>
                {LOCATE_MESSAGE[failure]}
              </Notice>
            </div>
          )}
        </div>

        <div className="loc__pick">
          <label htmlFor={searchId} className="loc__label">
            지역 직접 고르기
          </label>
          <input
            id={searchId}
            className="loc__search"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            placeholder="시·군·구 이름(예: 마포구, 해운대)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {results ? (
            <div className="loc__results" aria-live="polite">
              {results.length === 0 ? (
                <p className="loc__empty">'{query.trim()}'에 맞는 시·군·구가 없어요.</p>
              ) : (
                <ul className="loc__list" aria-label="검색 결과">
                  {results.map((s) => (
                    <li key={s.code}>
                      <AreaButton area={s} current={currentArea === s.code} onPick={pickArea} full />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <ChipGroup label="시·도">
                {SIDO_LIST.map((s) => (
                  <Chip key={s.code} selected={sido === s.code} onSelectedChange={() => setSido(s.code)}>
                    {s.short}
                  </Chip>
                ))}
              </ChipGroup>
              <ul className="loc__grid" aria-label={`${sidoOf(sido)?.short ?? ''} 시·군·구`}>
                {sigunguOfSido(sido).map((s) => (
                  <li key={s.code}>
                    <AreaButton area={s} current={currentArea === s.code} onPick={pickArea} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="loc__basis">
            지역을 고르면 그 시·군·구에서 가게가 가장 많이 모인 곳을 기준으로 찾아요({dataYearMonthDay} 상가 정보 기준).
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}

function AreaButton({
  area,
  current,
  onPick,
  full,
}: {
  area: Sigungu;
  current: boolean;
  onPick: (s: Sigungu) => void;
  full?: boolean;
}) {
  return (
    <button
      type="button"
      className="loc__area"
      aria-current={current ? 'true' : undefined}
      onClick={() => onPick(area)}
    >
      {full ? area.label : area.name}
    </button>
  );
}
