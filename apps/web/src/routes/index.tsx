import { Notice, PageTitle, TopBar } from '@now/ui';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/')({ component: Home });

// T04 골격. 실제 홈·탐색 화면은 T07에서 승인 디자인(D2)으로 만든다
function Home() {
  return (
    <>
      <TopBar />
      <main className="app-main">
        <PageTitle sub="지금은 개발 중인 빈 화면이에요.">NOW</PageTitle>
        <Notice tone="info">장소 탐색과 같이 정하기 기능은 아직 준비 중이에요.</Notice>
      </main>
    </>
  );
}
