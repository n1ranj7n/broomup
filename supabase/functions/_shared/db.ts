import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.ts';

/** Service-role client: bypasses RLS. Only use server-side, after checking the caller. */
export function adminClient(): SupabaseClient {
  return createClient(env.supabaseUrl(), env.serviceRoleKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface Caller {
  userId: string;
  role: string;
  isStaff: boolean;
}

/** Resolves the signed-in user from the Authorization header (null for anon key / missing token). */
export async function getCaller(req: Request, db: SupabaseClient): Promise<Caller | null> {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: profile } = await db.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  const role = (profile?.role as string) ?? 'citizen';
  return { userId: data.user.id, role, isStaff: ['crew', 'authority', 'admin'].includes(role) };
}
