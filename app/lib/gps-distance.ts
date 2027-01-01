// app/lib/gps-distance.ts
// Helper jarak GPS untuk validasi clock-in/clock-out.
//
// Titik GPS dari HP tidak pernah tepat 100% — akurasinya (meter) bisa
// puluhan meter (fix satelit bagus) sampai ratusan meter (fix kasar
// WiFi/cell, dalam gedung, atau cache). Karena itu validasi jarak
// memakai *jarak efektif*: jarak titik GPS ke site dikurangi
// ketidakpastian akurasinya. Kalau lingkaran akurasi GPS menyentuh
// area site, karyawan dianggap bisa berada di dalam site.
// Toleransi dibatasi maksimal 500m supaya fix seluler yang sangat
// kasar dari jauh tidak bisa lolos begitu saja.

export function calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

export const GPS_ACCURACY_TOLERANCE_MAX_M = 500

export function sanitizeAccuracy(value: unknown): number {
  const n = typeof value === 'number' ? value : NaN
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function effectiveDistance(distanceM: number, accuracyM?: number | null): number {
  const tolerance = Math.min(sanitizeAccuracy(accuracyM), GPS_ACCURACY_TOLERANCE_MAX_M)
  return Math.max(0, distanceM - tolerance)
}
