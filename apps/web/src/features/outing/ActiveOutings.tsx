// 홈 맨 위: 참여 중인 외출방(재입장). 불러오지 못하면 아무것도 그리지 않는다(홈의 주 기능은 탐색).
import { seoulClock } from '@now/domain';
import { Icon, SectionHeader } from '@now/ui';
import { Link } from '@tanstack/react-router';
import { useMySessions } from './queries.ts';

export function ActiveOutings() {
  const q = useMySessions();
  const items = q.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <section className="sec" aria-labelledby="my-outings">
      <SectionHeader id="my-outings" title="참여 중인 외출방" />
      <ul className="rows outing-rows">
        {items.map((o) => (
          <li key={o.sessionId}>
            <Link to="/outing/$id" params={{ id: o.sessionId }} className="outing-row">
              <span className="outing-row__body">
                <strong>{seoulClock(new Date(o.endsAt))}까지 외출</strong>
                <span>
                  {o.role === 'OWNER' ? '내가 만든 방' : '초대받은 방'} · {o.memberCount}/{o.maxMembers}명
                </span>
              </span>
              <Icon name="chevronRight" size={20} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
