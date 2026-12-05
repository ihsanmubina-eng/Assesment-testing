import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';

export type AppRole = 'admin' | 'teacher' | 'student';

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  identityNumber: string;
  role: AppRole;
  departmentId: number | null;
  academicClassId: number | null;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
  },
  providers: [
    Credentials({
      name: 'Credentials',
      credentials: {
        identifier: { label: 'NIM / NIP / Email', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const identifier = String(credentials?.identifier ?? '').trim();
        const password = String(credentials?.password ?? '');

        if (!identifier || !password) return null;

        const user = await prisma.user.findFirst({
          where: {
            isActive: true,
            OR: [
              { identityNumber: identifier },
              { email: identifier.toLowerCase() },
            ],
          },
        });

        if (!user) return null;

        const valid = await bcrypt.compare(password, user.password);
        if (!valid) return null;

        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          identityNumber: user.identityNumber,
          role: user.role as AppRole,
          departmentId: user.departmentId,
          academicClassId: user.academicClassId,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as {
          id: string;
          identityNumber: string;
          role: AppRole;
          departmentId: number | null;
          academicClassId: number | null;
        };
        token.userId = Number(u.id);
        token.identityNumber = u.identityNumber;
        token.role = u.role;
        token.departmentId = u.departmentId;
        token.academicClassId = u.academicClassId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const extended = session.user as unknown as SessionUser;
        extended.id = Number(token.userId);
        extended.identityNumber = String(token.identityNumber ?? '');
        extended.role = (token.role as AppRole) ?? 'student';
        extended.departmentId = (token.departmentId as number | null) ?? null;
        extended.academicClassId = (token.academicClassId as number | null) ?? null;
      }
      return session;
    },
  },
});

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user) return null;
  return session.user as unknown as SessionUser;
}

export async function requireRole(allowed?: AppRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }
  if (allowed && !allowed.includes(user.role)) {
    redirect(user.role === 'student' ? '/student/dashboard' : '/dashboard');
  }
  return user;
}
