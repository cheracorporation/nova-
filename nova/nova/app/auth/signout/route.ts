import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  await (await db()).auth.signOut();
  return NextResponse.redirect(new URL('/login', request.url), 303);
}
