import { SessionView } from '@now-exp/shared';
import { createFileRoute } from '@tanstack/react-router';

// 세션은 개인 화면이라 SSR하지 않는다(실시간 스트림은 브라우저에서만)
export const Route = createFileRoute('/j/$token')({
  ssr: false,
  component: SessionPage,
});

function SessionPage() {
  const { token } = Route.useParams();
  return <SessionView token={token} />;
}
