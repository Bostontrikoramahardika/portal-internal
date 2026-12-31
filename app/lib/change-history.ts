/**
 * Histori perubahan aplikasi (sumber data halaman /dashboard/histori).
 *
 * Aturan main di halaman Doctor (scripts/app-control.mjs) dan test:
 * - Entri TIDAK PERNAH dihapus; perbaikan dicatat sebagai entri baru.
 * - Setiap commit fitur/keamanan/perbaikan besar wajib menambah 1 entri di PR yang sama.
 * - Tanggal ISO (YYYY-MM-DD), urutan tampil terbaru di atas.
 */
export type ChangeCategory =
  | 'kontrol'
  | 'keamanan'
  | 'data'
  | 'desain'
  | 'absensi'
  | 'sistem'
  | 'dokumen'

export type ChangeStatus = 'live' | 'pr' | 'branch' | 'rencana'

export interface ChangeEntry {
  id: string
  tanggal: string
  judul: string
  kategori: ChangeCategory
  status: ChangeStatus
  ringkasan: string
  commits?: string[]
  fileTerkait?: string[]
  rollback?: string
}

export const CHANGE_HISTORY: ChangeEntry[] = [
  {
    id: '2026-12-30-fase-a-doctor-histori',
    tanggal: '2026-12-30',
    judul: 'Fase A: gerbang kontrol aplikasi, halaman Doctor, dan Histori',
    kategori: 'kontrol',
    status: 'branch',
    ringkasan:
      'Inventaris akses semua route/halaman dibekukan sebagai baseline anti-penyimpangan. Ditambah halaman Doctor (diagnosa env/inventaris + perbaikan aman file nyasar di mode lokal) dan halaman Histori Perubahan. Script check:control menolak route/halaman baru tak terdaftar, penurunan auth, emoji/hex arbitrer/file skrip root yang bertambah, dan perubahan token tema.',
    fileTerkait: [
      'scripts/app-control.mjs',
      'app/lib/access-inventory.json',
      'app/lib/change-history.ts',
      'app/lib/doctor-status.ts',
      'app/api/doctor/status/route.ts',
      'app/api/doctor/repair/route.ts',
      'app/dashboard/doctor/page.tsx',
      'app/dashboard/histori/page.tsx',
    ],
    rollback: 'Revert commit Fase A ini; tidak ada migrasi database yang menyertainya.',
  },
  {
    id: '2026-12-30-dokumen-revisi-kerangka',
    tanggal: '2026-12-30',
    judul: 'Dokumen revisi kerangka dasar di Google Drive (00A)',
    kategori: 'dokumen',
    status: 'live',
    ringkasan:
      'Dokumen baru 00A - REVISI KERANGKA DASAR (kontrol aplikasi dulu) di folder BTM - Skema Upgrade (Nov 2026). Urutan baru: kontrol aplikasi, keamanan, penyimpanan data, desain & struktur halaman. Ke-18 dokumen lama tidak diubah.',
  },
  {
    id: '2026-12-30-fase-0-1-2-branch',
    tanggal: '2026-12-30',
    judul: 'FASE 0+1+2 selesai di branch (menunggu PR merge)',
    kategori: 'keamanan',
    status: 'pr',
    ringkasan:
      'Upload Drive privat secara default + proxy MCU, Supabase fail-fast, logging 50 catch kosong, dan suite Vitest 69 test + gate doctor di CI. Sudah di-rebase ke main terbaru dan ter-push; belum live sampai PR digabung setelah dump DB, cek env, CI dan Vercel Preview hijau.',
    commits: ['268a5fe', '9992b52', 'f697391'],
    rollback: 'Branch dapat dibuang tanpa memengaruhi production; main tetap di 2f3a9ea.',
  },
  {
    id: '2026-12-30-shift-boundary',
    tanggal: '2026-12-30',
    judul: 'Perbaikan batas shift absensi (05:30 tidak lagi salah shift)',
    kategori: 'absensi',
    status: 'live',
    ringkasan:
      'Satu aturan baku di semua penentu shift: SIANG mulai 06:00, MALAM mulai 18:00; absen lebih awal terhitung shift yang akan datang (SIANG 05:00-16:59, MALAM 17:00-04:59). Sudah live di production.',
    commits: ['2f3a9ea'],
    fileTerkait: [
      'app/lib/absensi-kode.ts',
      'app/lib/attendance-corrections.ts',
      'app/lib/timezone.ts',
      'app/api/crew-on-duty/route.ts',
    ],
    rollback: 'Revert commit 2f3a9ea di main.',
  },
]

export const CHANGE_CATEGORY_LABEL: Record<ChangeCategory, string> = {
  kontrol: 'Kontrol Aplikasi',
  keamanan: 'Keamanan',
  data: 'Penyimpanan Data',
  desain: 'Desain & Struktur',
  absensi: 'Absensi',
  sistem: 'Sistem',
  dokumen: 'Dokumen',
}

export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  live: 'LIVE di production',
  pr: 'Menunggu PR / merge',
  branch: 'Di branch pengembangan',
  rencana: 'Rencana',
}
