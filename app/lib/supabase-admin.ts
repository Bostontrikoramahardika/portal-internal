import { createClient } from "@supabase/supabase-js";

// FASE 0 (dokumen 90): fail-fast dengan SERVICE_ROLE_KEY.
// Fallback lama ke anon key / string kosong dihapus — client admin
// tidak boleh diam-diam berjalan dengan kunci lemah.
function requiredEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Environment variable ${name} belum diisi. ` +
        `supabaseAdmin membutuhkan ${name} (bukan anon key) — set nilainya di .env / Vercel env.`,
    );
  }
  return value;
}

const supabaseUrl = requiredEnv(
  "NEXT_PUBLIC_SUPABASE_URL",
  process.env.NEXT_PUBLIC_SUPABASE_URL,
);
const supabaseServiceKey = requiredEnv(
  "SUPABASE_SERVICE_ROLE_KEY",
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});
