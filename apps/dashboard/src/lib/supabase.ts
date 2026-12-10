import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_MODE, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

export const supabase: SupabaseClient | null = DEMO_MODE ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
