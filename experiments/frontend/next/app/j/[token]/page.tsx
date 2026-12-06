import { SessionView } from '../../views';

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SessionView token={token} />;
}
