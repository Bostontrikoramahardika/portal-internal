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
  },
});
