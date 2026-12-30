// app/lib/supabase.ts
// v2.0 - Chat 5: Added supabaseAdmin dengan service_role
// FASE 0 (dokumen 90): fail-fast — error jelas bila env kosong,
// tidak lagi jalan diam-diam dengan key kosong/anon.

import { createClient } from '@supabase/supabase-js'

function requiredEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Environment variable ${name} belum diisi. ` +
        `Aplikasi tidak bisa start tanpa ${name} — set nilainya di .env / Vercel env.`,
    )
  }
  return value
}

const supabaseUrl = requiredEnv(
  'NEXT_PUBLIC_SUPABASE_URL',
  process.env.NEXT_PUBLIC_SUPABASE_URL,
)
const supabaseAnonKey = requiredEnv(
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
)
const supabaseServiceRoleKey = requiredEnv(
  'SUPABASE_SERVICE_ROLE_KEY',
  process.env.SUPABASE_SERVICE_ROLE_KEY,
)

// ---------- CLIENT UNTUK USER (dengan RLS aktif) ----------
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
})

// ---------- CLIENT UNTUK SERVER-SIDE (bypass RLS) ----------
// HANYA gunakan di API route (server-side), JANGAN import di client component
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
})
