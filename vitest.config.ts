import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// FASE 2 (dokumen 90): test otomatis untuk logika murni paling rawan
// (kode absensi, timezone WITA, jabatan->role, permission, drive-url).
// Sengaja hanya menguji modul tanpa efek samping DB/network supaya
// cepat dan bisa jalan di CI tanpa kredensial apa pun.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Modul yang diimpor test tertentu membangun client Supabase saat import
    // (sekarang fail-fast bila env kosong). Nilai dummy ini hanya agar import
    // tidak melempar error — test tidak pernah menyentuh database/network.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'vitest-dummy-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'vitest-dummy-service-role-key',
    },
  },
});
