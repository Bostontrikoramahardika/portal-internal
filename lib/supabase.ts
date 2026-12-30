import { createClient } from '@supabase/supabase-js';

// FASE 0 (dokumen 90): fail-fast. File ini hanya dipakai route server,
// jadi wajib SERVICE_ROLE_KEY — fallback ke anon key / string kosong dihapus.
function requiredEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Environment variable ${name} belum diisi. ` +
        `Aplikasi tidak bisa start tanpa ${name} — set nilainya di .env / Vercel env.`,
    );
  }
  return value;
}

const supabaseUrl = requiredEnv(
  'NEXT_PUBLIC_SUPABASE_URL (atau SUPABASE_URL)',
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL,
);
const supabaseKey = requiredEnv(
  'SUPABASE_SERVICE_ROLE_KEY',
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

export const supabase = createClient(supabaseUrl, supabaseKey);
export default supabase;
