// app/lib/drive-url.ts
// FASE 0 (dokumen 90): file MCU di Google Drive sekarang PRIVATE.
// URL lama di database masih berupa link Drive publik
// (https://drive.google.com/file/d/<id>/view...) — helper ini
// mengubahnya menjadi path proxy aplikasi yang terautentikasi
// (/api/mcu/download/<id>) supaya tetap bisa dibuka user login.
// URL non-Drive (mis. Supabase Storage) dibiarkan apa adanya.

export function extractDriveFileId(
  url: string | null | undefined,
): string | null {
  if (!url || !url.includes('drive.google.com')) return null
  const match =
    url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  return match ? match[1] : null
}

export function toMcuDownloadUrl(
  url: string | null | undefined,
): string {
  if (!url) return ''
  if (url.startsWith('/api/mcu/download/')) return url
  const fileId = extractDriveFileId(url)
  return fileId ? `/api/mcu/download/${fileId}` : url
}
