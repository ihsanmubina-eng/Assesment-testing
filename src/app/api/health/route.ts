import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Lightweight database health-check & keep-alive endpoint.
 * Performs a real read-only query against PostgreSQL (Supabase)
 * without exposing sensitive data or mutating any rows.
 */
export async function GET() {
  const startedAt = Date.now();

  try {
    const [, periodCount] = await Promise.all([
      prisma.$queryRaw`SELECT 1`,
      prisma.assessmentPeriod.count(),
    ]);

    return NextResponse.json(
      {
        ok: true,
        database: 'connected',
        periods: periodCount,
        latencyMs: Date.now() - startedAt,
        checkedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        database: 'unreachable',
        checkedAt: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  }
}

export async function HEAD() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return new NextResponse(null, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    });
  } catch {
    return new NextResponse(null, {
      status: 503,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    });
  }
}
