import { logWarn } from './log';
// app/lib/gps-cache.ts v2.0 — FAST GPS with 3-layer strategy
// Layer 1: Cache (< 5 menit) → INSTANT
// Layer 2: Low accuracy (WiFi/Cell) → 2-5 detik
// Layer 3: High accuracy (GPS satellite) → background upgrade

export type GpsCoords = {
  lat: number
  lng: number
  accuracy: number
  timestamp: number
  source?: 'cache' | 'fast' | 'accurate' | 'fallback'
}

const CACHE_KEY = 'btm_gps_cache_v1'
const CACHE_KEY_PERSIST = 'btm_gps_persist_v1' // untuk fallback last-known
const CACHE_DURATION = 5 * 60 * 1000 // 5 menit

// ═══════════════ CACHE MANAGEMENT ═══════════════
export function getCachedGps(): GpsCoords | null {
  if (typeof window === 'undefined') return null
  try {
    const cached = sessionStorage.getItem(CACHE_KEY)
    if (!cached) return null
    const parsed: GpsCoords = JSON.parse(cached)
    if (Date.now() - parsed.timestamp > CACHE_DURATION) {
      sessionStorage.removeItem(CACHE_KEY)
      return null
    }
    return { ...parsed, source: 'cache' }
  } catch {
    return null
  }
}

// Persistent cache (localStorage) — untuk fallback last-known
export function getPersistedGps(): GpsCoords | null {
  if (typeof window === 'undefined') return null
  try {
    const cached = localStorage.getItem(CACHE_KEY_PERSIST)
    if (!cached) return null
    return JSON.parse(cached) as GpsCoords
  } catch {
    return null
  }
}

export function setCachedGps(lat: number, lng: number, accuracy: number, source?: GpsCoords['source']) {
  if (typeof window === 'undefined') return
  try {
    const data: GpsCoords = { lat, lng, accuracy, timestamp: Date.now(), source }
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(data))
    // Persist juga di localStorage untuk fallback
    localStorage.setItem(CACHE_KEY_PERSIST, JSON.stringify(data))
  } catch (err) {
    logWarn('gps-cache:save-coords', err)
  }
}

export function clearGpsCache() {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(CACHE_KEY)
}

// ═══════════════ FAST GPS (Low Accuracy) ═══════════════
function getFastGps(): Promise<GpsCoords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser tidak support GPS'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: GpsCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: Date.now(),
          source: 'fast',
        }
        setCachedGps(coords.lat, coords.lng, coords.accuracy, 'fast')
        resolve(coords)
      },
      (err) => reject(err),
      {
        enableHighAccuracy: false, // ⚡ FAST — WiFi/Cell tower
        timeout: 8000,             // 8 detik cukup untuk low accuracy
        maximumAge: 60000,         // Terima cache OS 1 menit
      }
    )
  })
}

// ═══════════════ ACCURATE GPS (High Accuracy) ═══════════════
function getAccurateGps(): Promise<GpsCoords> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser tidak support GPS'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: GpsCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: Date.now(),
          source: 'accurate',
        }
        setCachedGps(coords.lat, coords.lng, coords.accuracy, 'accurate')
        resolve(coords)
      },
      (err) => reject(err),
      {
        enableHighAccuracy: true,  // 🎯 ACCURATE — GPS satellite
        timeout: 25000,            // 25 detik untuk lock satellite
        maximumAge: 0,             // selalu fix baru, jangan pakai cache OS
      }
    )
  })
}

// ═══════════════ MAIN: SMART GPS (3-layer strategy) ═══════════════
export async function getSmartGps(opts?: {
  onProgress?: (msg: string) => void
  allowFallback?: boolean // izinkan pakai last-known kalau semua gagal
  forSubmit?: boolean // untuk submit absen: GPS harus segar & akurat, bukan cache lama
}): Promise<GpsCoords> {
  const { onProgress, allowFallback = true, forSubmit = false } = opts || {}

  // Layer 1: Cache session (< 5 menit) — INSTANT
  const cached = getCachedGps()
  if (cached) {
    // Untuk submit absen, cache hanya dipercaya kalau masih sangat segar
    // (< 60 detik) dan akurat (<= 150m). Selain itu lanjut ke GPS akurat
    // supaya posisi lama tidak ikut terkirim saat karyawan sudah pindah.
    const freshForSubmit = Date.now() - cached.timestamp <= 60_000 && cached.accuracy <= 150
    if (!forSubmit || freshForSubmit) {
      onProgress?.('📍 GPS dari cache (instant)')
      // Background upgrade — refresh cache untuk next call (fire-and-forget)
      getAccurateGps().catch(() => {})
      return cached
    }
    onProgress?.('📍 GPS cache kurang segar/akurasi untuk absen, mencari GPS akurat...')
  }

  if (forSubmit) {
    // Jalur submit: akurat dulu, baru cepat, terakhir fallback yang masih baru.
    // Mode offline tetap bisa: pemanggil menyimpan hasil ini ke antrian lokal
    // bila pengiriman ke server gagal.
    try {
      onProgress?.('🎯 Mencari GPS akurat...')
      return await getAccurateGps()
    } catch (accErr) {
      console.warn('[GPS submit] Accurate failed, trying fast...', accErr)
    }
    try {
      onProgress?.('GPS akurat gagal, memakai GPS cepat...')
      return await getFastGps()
    } catch (fastErr) {
      console.warn('[GPS submit] Fast failed', fastErr)
      if (allowFallback) {
        const persisted = getPersistedGps()
        if (persisted && Date.now() - persisted.timestamp <= 30 * 60 * 1000) {
          onProgress?.('⚠️ Pakai lokasi terakhir yang tersimpan')
          return { ...persisted, source: 'fallback' }
        }
      }
      throw new Error('GPS tidak bisa didapat. Pastikan lokasi HP aktif & sinyal ada.')
    }
  }

  // Layer 2: Fast GPS (WiFi/Cell) — 2-8 detik
  try {
    onProgress?.('🚀 Mencari lokasi cepat...')
    const fast = await getFastGps()
    // Background upgrade ke high accuracy (fire-and-forget)
    getAccurateGps().catch(() => {})
    return fast
  } catch (fastErr) {
    console.warn('[GPS] Fast failed, trying accurate...', fastErr)
  }

  // Layer 3: Accurate GPS — 25 detik
  try {
    onProgress?.('🎯 Mencari GPS akurat (bisa sampai 25 detik)...')
    const accurate = await getAccurateGps()
    return accurate
  } catch (accErr) {
    console.warn('[GPS] Accurate failed', accErr)
    
    // Layer 4: Fallback ke last-known (persist)
    if (allowFallback) {
      const persisted = getPersistedGps()
      if (persisted) {
        onProgress?.('⚠️ Pakai lokasi terakhir yang tersimpan')
        return { ...persisted, source: 'fallback' }
      }
    }
    
    throw new Error('GPS tidak bisa didapat. Pastikan lokasi HP aktif & sinyal ada.')
  }
}

// ═══════════════ BACKWARD COMPAT ═══════════════
// Alias supaya tidak breaking existing code
export function getGpsWithCache(options?: PositionOptions): Promise<GpsCoords> {
  return getSmartGps()
}
