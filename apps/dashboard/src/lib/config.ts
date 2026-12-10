const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const placeholder = (v?: string) => !v || v.includes('YOUR-');

/** DEMO_MODE: seeded mock data, no network. On when VITE_DEMO_MODE=true or Supabase keys are missing. */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true' || placeholder(url) || placeholder(key);
export const SUPABASE_URL = url ?? '';
export const SUPABASE_ANON_KEY = key ?? '';
