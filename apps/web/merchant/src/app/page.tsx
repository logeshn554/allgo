import { redirect } from 'next/navigation';
import { getServerIdentity } from '../lib/server-auth';

export default async function MerchantHomePage() {
  const result = await getServerIdentity();
  if (result.status === 'authenticated') {
    redirect('/dashboard');
  }
  redirect('/login');
}
