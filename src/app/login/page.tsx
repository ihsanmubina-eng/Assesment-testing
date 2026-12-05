import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { LoginForm } from './LoginForm';

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(user.role === 'student' ? '/student/dashboard' : '/dashboard');
  }

  return <LoginForm />;
}
