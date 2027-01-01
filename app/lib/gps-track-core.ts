// app/lib/gps-track-core.ts
// Logika murni GPS Track karyawan — dipakai bersama oleh:
// - client tracker (app/lib/gps-track.ts): kapan boleh merekam titik
// - server (app/api/gps/track): validasi titik masuk sesuai roster
// - halaman HR (app/dashboard/gps-track): hitung jarak & statistik
// File ini sengaja tanpa akses browser/DB agar aman di-import di server
// dan bisa di-unit-test.

import { calculateDistance } from './gps-distance'

// Zona waktu acuan aplikasi (site WITA). Dipakai untuk jendela shift
// dan penentuan tanggal titik GPS.
export const GPS_TRACK_TIMEZONE = 'Asia/Makassar'

// Aturan baku perusahaan (sama dengan absensi):
// - SIANG: 05:00 - 16:59 waktu site
// - MALAM: 17:00 - 04:59 waktu site (tanggal roster = hari shift mulai)
export const SHIFT_SIANG_START_MIN = 5 * 60 // 05:00
export const SHIFT_MALAM_START_MIN = 17 * 60 // 17:00

export type RosterShiftWindow = 'SIANG' | 'MALAM'

/**
 * Normalisasi kode shift dari tabel rosters menjadi jendela waktu.
 * Kode kanonik tersimpan: S, M, OFF, CR, SCK, MCK, CT, ID, TR, LV.
 * SCK = siang kompensasi, MCK = malam kompensasi.
 * Kode panjang/legacy juga diterima agar data lama tidak terlewat.
 */
export function normalizeRosterShift(code: unknown): RosterShiftWindow | null {
  const c = String(code ?? '').trim().toUpperCase()
  if (['S', 'SCK', 'SIANG', 'DS', 'DAY', 'P', 'L'].includes(c)) return 'SIANG'
  if (['M', 'MCK', 'MALAM', 'NS', 'N', 'NIGHT'].includes(c)) return 'MALAM'
  return null
}

/** Tambah/kurang hari pada string tanggal 'YYYY-MM-DD' (aman DST-less, UTC). */
export function addDaysToDateStr(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 1970, (m || 1) - 1, (d || 1) + delta))
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${dt.getUTCFullYear()}-${mm}-${dd}`
}

/** Pecah waktu absolut menjadi tanggal site + menit-dalam-hari site. */
export function siteDateAndMinutes(
  when: Date,
  timeZone: string = GPS_TRACK_TIMEZONE,
): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(when)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
  const hour = Number(get('hour')) % 24 // sebagian engine memberi '24' tengah malam
  const minute = Number(get('minute'))
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: hour * 60 + minute,
  }
}

/**
 * Apakah `when` berada di dalam jendela shift terjadwal (roster) karyawan?
 * rosterByDate: map 'YYYY-MM-DD' -> shift_code dari tabel rosters.
 *
 * - Roster SIANG tanggal D: 05:00 <= waktu(D) < 17:00
 * - Roster MALAM tanggal D: waktu(D) >= 17:00, dan tumpah ke D+1 sampai 05:00
 * Hari OFF/CUTI/IZIN dan hari tanpa roster: di luar jendela (tidak direkam).
 */
export function isWithinShiftWindow(
  when: Date,
  rosterByDate: Record<string, string>,
  timeZone: string = GPS_TRACK_TIMEZONE,
): boolean {
  const { date, minutes } = siteDateAndMinutes(when, timeZone)
  const today = normalizeRosterShift(rosterByDate[date])
  if (
    today === 'SIANG' &&
    minutes >= SHIFT_SIANG_START_MIN &&
    minutes < SHIFT_MALAM_START_MIN
  ) {
    return true
  }
  if (today === 'MALAM' && minutes >= SHIFT_MALAM_START_MIN) {
    return true
  }
  // Tumpahan shift MALAM kemarin (berakhir 04:59 hari ini).
  const prevDate = addDaysToDateStr(date, -1)
  if (
    normalizeRosterShift(rosterByDate[prevDate]) === 'MALAM' &&
    minutes < SHIFT_SIANG_START_MIN
  ) {
    return true
  }
  return false
}

// ---------- Aturan perekaman titik (hemat baterai & storage) ----------

// Titik baru dicatat bila karyawan berpindah minimal sekian meter...
export const TRACK_MIN_MOVE_M = 30
// ...atau bila sudah sekian lama sejak titik terakhir (tanda "diam di sini").
export const TRACK_MAX_GAP_MS = 5 * 60 * 1000
// Fix dengan ketidakpastian lebih besar dari ini tidak dipakai sama sekali.
export const TRACK_MAX_ACCURACY_M = 1000

export interface TrackPointRef {
  latitude: number
  longitude: number
  recordedAtMs: number
}

export function shouldRecordTrackPoint(
  prev: TrackPointRef | null,
  next: TrackPointRef & { accuracy: number },
): boolean {
  if (!Number.isFinite(next.accuracy) || next.accuracy > TRACK_MAX_ACCURACY_M) {
    return false
  }
  if (!prev) return true
  if (next.recordedAtMs - prev.recordedAtMs >= TRACK_MAX_GAP_MS) return true
  return (
    calculateDistance(prev.latitude, prev.longitude, next.latitude, next.longitude) >=
    TRACK_MIN_MOVE_M
  )
}

// ---------- Statistik track ----------

export interface TrackPointInput {
  latitude: number
  longitude: number
  accuracy?: number | null
  recorded_at: string | Date
}

export interface TrackStats {
  totalDistanceM: number
  pointCount: number
  firstAt: string | null
  lastAt: string | null
  durationSec: number
}

export function computeTrackStats(points: TrackPointInput[]): TrackStats {
  const sorted = [...points].sort(
    (a, b) => +new Date(a.recorded_at) - +new Date(b.recorded_at),
  )
  let total = 0
  for (let i = 1; i < sorted.length; i++) {
    total += calculateDistance(
      sorted[i - 1].latitude,
      sorted[i - 1].longitude,
      sorted[i].latitude,
      sorted[i].longitude,
    )
  }
  const firstAt = sorted.length ? new Date(sorted[0].recorded_at).toISOString() : null
  const lastAt = sorted.length
    ? new Date(sorted[sorted.length - 1].recorded_at).toISOString()
    : null
  return {
    totalDistanceM: Math.round(total),
    pointCount: sorted.length,
    firstAt,
    lastAt,
    durationSec:
      firstAt && lastAt
        ? Math.max(0, Math.round((+new Date(lastAt) - +new Date(firstAt)) / 1000))
        : 0,
  }
}

// ---------- Hak akses melihat track ----------
// Keputusan: hanya HR & Super Admin yang boleh melihat track karyawan.

export const HR_TRACK_ROLES = [
  'hr_ho',
  'hr_site',
  'hrga',
  'hrga_site',
  'hrga_pusat',
  'hrga_oprek',
]

export function isHrTrackRole(roles: unknown, isSuperAdmin?: boolean): boolean {
  if (isSuperAdmin === true) return true
  const list = Array.isArray(roles) ? roles.map((r) => String(r).toLowerCase()) : []
  return list.some((r) => HR_TRACK_ROLES.includes(r))
}
