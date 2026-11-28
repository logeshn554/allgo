import { HandleProfileView } from '@/components/HandleProfileView';

export default async function UserPublicProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  return <HandleProfileView rawHandle={handle} expectedKind="USER" />;
}
