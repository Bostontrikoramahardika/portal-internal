// app/lib/gps-track.ts
// Tracker GPS karyawan di sisi browser (web app).
//
// Keputusan desain (disetujui user):
// - Jalan HANYA selama jam shift sesuai roster (SIANG 05:00-16:59 /
//   MALAM 17:00-04:59 waktu site). Di luar itu GPS tidak disentuh sama sekali.
// - Berbasis web: watchPosition aktif hanya saat aplikasi terbuka.
//   Aplikasi ditutup = titik berhenti (keterbatasan browser, disadari).
// - Titik disimpan dulu ke IndexedDB lalu disync berkala ke /api/gps/track.
//   Offline tetap merekam; sync menyusul saat jaringan kembali.
// - Hemat baterai/storage: titik dicatat bila berpindah >= 30 m,
//   atau tiap 5 menit saat diam (penanda "masih di sini").

import {
  isWithinShiftWindow,
  shouldRecordTrackPoint,
  type TrackPointRef,
} from './gps-track-core'
import {
  countQueuedGpsTrackPoints,
  deleteGpsTrackPoints,
  getQueuedGpsTrackPoints,
  saveGpsTrackPoint,
} from './offlineDB'

const TICK_MS = 30_000
const SYNC_EVERY_MS = 60_000
const ROSTER_REFRESH_MS = 30 * 60 * 1000
const SYNC_BATCH = 200
const SYNC_MAX_LOOPS = 10
const QUEUE_CAP = 10000
const SAVE_TRIGGER_SYNC = 10

let activeStop: (() => void) | null = null

export function startGpsTracking(): () => void {
  if (typeof window === 'undefined') return () => {}
  if (!('geolocation' in navigator)) return () => {}
  if (activeStop) return activeStop

  let stopped = false
  let watchId: number | null = null
  let deniedUntil = 0
  let rosterByDate: Record<string, string> = {}
  let lastRecorded: TrackPointRef | null = null
  let savedSinceSync = 0
  let syncing = false

  const insideNow = () => isWithinShiftWindow(new Date(), rosterByDate)

  async function refreshRoster() {
    try {
      const res = await fetch('/api/data?menu=roster_saya', {
        credentials: 'same-origin',
      })
      if (!res.ok) return
      const data = await res.json()
      const rows = Array.isArray(data?.rows) ? data.rows : []
      const map: Record<string, string> = {}
      for (const r of rows) {
        const t = String(r?.tanggal || '').slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(t)) map[t] = String(r?.roster || '')
      }
      if (Object.keys(map).length > 0) rosterByDate = map
    } catch {
      // Roster tidak terambil (offline/403): pertahankan map lama.
    }
  }

  async function syncNow() {
    if (syncing) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    syncing = true
    try {
      for (let i = 0; i < SYNC_MAX_LOOPS; i++) {
        const queued = await getQueuedGpsTrackPoints(SYNC_BATCH)
        if (!queued.length) break
        const res = await fetch('/api/gps/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            points: queued.map((p) => ({
              latitude: p.latitude,
              longitude: p.longitude,
              accuracy: p.accuracy,
              recorded_at: p.recorded_at,
            })),
          }),
        })
        // Server menjawab 200 = batch sudah diproses (titik di luar shift
        // atau duplikat memang sengaja ditolak permanen, jangan di-retry).
        // Non-200 (jaringan/503): antrean dipertahankan untuk sync berikutnya.
        if (!res.ok) break
        await deleteGpsTrackPoints(
          queued.map((p) => p.id as number).filter((id) => typeof id === 'number'),
        )
        savedSinceSync = 0
      }
    } catch {
      // Gagal jaringan: antrean tetap aman di IndexedDB.
    } finally {
      syncing = false
    }
  }

  async function enforceQueueCap() {
    try {
      const total = await countQueuedGpsTrackPoints()
      if (total > QUEUE_CAP) {
        const excess = await getQueuedGpsTrackPoints(total - QUEUE_CAP)
        await deleteGpsTrackPoints(
          excess.map((p) => p.id as number).filter((id) => typeof id === 'number'),
        )
      }
    } catch {
      // abaikan: cap adalah pengaman terakhir, bukan jalur kritis
    }
  }

  function startWatch() {
    if (stopped || watchId !== null) return
    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          void onPosition(pos)
        },
        (err) => {
          // Izin ditolak / timeout: jangan spam restart tiap tick.
          deniedUntil = Date.now() + 5 * 60 * 1000
          stopWatch()
          if (err?.code === 1) console.warn('[GPS Track] Izin lokasi ditolak')
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
      )
    } catch {
      watchId = null
    }
  }

  function stopWatch() {
    if (watchId !== null) {
      try {
        navigator.geolocation.clearWatch(watchId)
      } catch {
        // abaikan
      }
      watchId = null
    }
  }

  async function onPosition(pos: GeolocationPosition) {
    if (stopped) return
    if (!insideNow()) return
    const next = {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? 0,
      recordedAtMs: pos.timestamp || Date.now(),
    }
    if (!shouldRecordTrackPoint(lastRecorded, next)) return
    lastRecorded = {
      latitude: next.latitude,
      longitude: next.longitude,
      recordedAtMs: next.recordedAtMs,
    }
    try {
      await saveGpsTrackPoint({
        latitude: next.latitude,
        longitude: next.longitude,
        accuracy: next.accuracy,
        recorded_at: new Date(next.recordedAtMs).toISOString(),
      })
    } catch {
      return
    }
    savedSinceSync++
    if (savedSinceSync >= SAVE_TRIGGER_SYNC) void syncNow()
  }

  function tick() {
    if (stopped) return
    const inside = insideNow()
    if (inside) {
      if (watchId === null && Date.now() >= deniedUntil) startWatch()
    } else if (watchId !== null) {
      stopWatch()
      void syncNow()
    }
  }

  const tickTimer = setInterval(tick, TICK_MS)
  const syncTimer = setInterval(() => {
    void syncNow()
  }, SYNC_EVERY_MS)
  const rosterTimer = setInterval(() => {
    void refreshRoster().then(() => {
      tick()
      void enforceQueueCap()
    })
  }, ROSTER_REFRESH_MS)

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      tick()
      void syncNow()
    }
  }
  const onOnline = () => {
    void syncNow()
  }
  const onPageHide = () => {
    void syncNow()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)
  window.addEventListener('pagehide', onPageHide)

  // Mulai: ambil roster, cek jendela shift, flush antrean lama.
  void (async () => {
    await refreshRoster()
    if (stopped) return
    tick()
    void syncNow()
  })()

  const stop = () => {
    if (stopped) return
    clearInterval(tickTimer)
    clearInterval(syncTimer)
    clearInterval(rosterTimer)
    stopWatch()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('pagehide', onPageHide)
    activeStop = null
    const flush = syncNow() // guard menjalankan sinkron sebelum flag stopped
    stopped = true
    void flush
  }

  activeStop = stop
  return stop
}
