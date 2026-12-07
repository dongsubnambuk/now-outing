import { Notice, PageTitle, TopBar } from '@now/ui';
import { createFileRoute, notFound } from '@tanstack/react-router';

/** 초대 토큰 형식은 T08에서 정한다. 지금은 URL 안전 문자와 길이만 확인한다 */
const TOKEN = /^[A-Za-z0-9_-]{1,256}$/;

export const Route = createFileRoute('/j/$token')({
  beforeLoad: ({ params }) => {
    if (!TOKEN.test(params.token)) throw notFound();
  },
  component: Invite,
});

// 초대 deep link 골격. 토큰 검증·참여는 T08에서 서버 API로 구현한다. 토큰을 화면·로그에 출력하지 않는다
function Invite() {
  return (
    <>
      <TopBar />
      <main className="app-main">
        <PageTitle sub="링크로 바로 열리는지 확인하는 화면이에요.">초대 링크</PageTitle>
        <Notice tone="info">초대 참여 기능은 아직 준비 중이에요.</Notice>
      </main>
    </>
  );
}
