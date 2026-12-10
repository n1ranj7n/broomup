const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const placeholder = (v?: string) => !v || v.includes('YOUR-');

/** DEMO_MODE: mock backend, no network. On when EXPO_PUBLIC_DEMO_MODE=true or keys are missing. */
export const DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE === 'true' || placeholder(url) || placeholder(key);
export const SUPABASE_URL = url ?? '';
export const SUPABASE_ANON_KEY = key ?? '';
