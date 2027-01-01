// app/lib/log.ts
// FASE 1 (dokumen 90): helper logging terpusat.
//
// Tujuan: error tidak lagi "ditelan" diam-diam oleh catch {} kosong.
// Semua pemanggil lama tetap berperilaku sama (fallback/return seperti
// sebelumnya) — yang berubah hanya errornya dicatat dengan konteks.
//
// Catatan: implementasi saat ini hanya ke console (server & client aman,
// tanpa import server-only). Integrasi Sentry/DB error_logs adalah
// langkah lanjutan FASE 1 bila DSN tersedia — cukup tambahkan di sini,
// pemanggil tidak perlu diubah.

export type LogMetadata = Record<string, unknown>;

function format(
  level: 'ERROR' | 'WARN',
  context: string,
  error?: unknown,
  metadata?: LogMetadata,
): void {
  const prefix = `[BTM][${level}][${context}]`;
  const logger: (...args: unknown[]) => void =
    level === 'ERROR' ? console.error.bind(console) : console.warn.bind(console);
  if (metadata && Object.keys(metadata).length > 0) {
    logger(prefix, error ?? '', metadata);
  } else {
    logger(prefix, error ?? '');
  }
}

/** Error kritis: data bisa tidak tersimpan / uang / medis / import / approval. */
export function logError(
  context: string,
  error?: unknown,
  metadata?: LogMetadata,
): void {
  format('ERROR', context, error, metadata);
}

/** Error penting tapi tidak langsung merusak data: load UI, cache, token, notifikasi. */
export function logWarn(
  context: string,
  error?: unknown,
  metadata?: LogMetadata,
): void {
  format('WARN', context, error, metadata);
}
