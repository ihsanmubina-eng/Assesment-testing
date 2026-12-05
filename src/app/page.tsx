import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role === 'student') {
    redirect('/student/dashboard');
  }
  redirect('/dashboard');
}
