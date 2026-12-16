import { NextResponse, type NextRequest } from 'next/server';
import { adminDb, db } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (!code) return NextResponse.redirect(new URL('/login', request.url));
  const supabase = await db();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL('/login?error=Sign-in failed', request.url));

  const user = data.user;
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  // Ownership requires a Google identity whose own claims say this address is verified.
  const verified = user.identities?.some((i: any) =>
    i.provider === 'google' &&
    i.identity_data?.email?.toLowerCase() === owner &&
    i.identity_data?.email_verified === true);
  if (owner && verified) {
    const { error: claimError } = await adminDb().rpc('claim_owner', { u: user.id });
    if (claimError) console.error('claim_owner failed', claimError.message);
  }
  return NextResponse.redirect(new URL('/', request.url));
}
