import { notFound } from 'next/navigation';
import { Console } from '../../components/console';
const views = ['dashboard', 'profile', 'projects', 'teams', 'environments', 'servers', 'applications', 'monitoring', 'alerts', 'alert-rules', 'users', 'access-requests'];
export default async function WorkspacePage({ params }: { params: Promise<{view: string}> }) {
  const { view } = await params;
  if (!views.includes(view)) notFound();
  return <Console initialPage={view} />;
}
