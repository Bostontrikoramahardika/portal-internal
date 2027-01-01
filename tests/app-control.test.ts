import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ACCESS_INVENTORY,
  REQUIRED_ENV_VARS,
  buildDoctorStatus,
  envPresence,
  inventorySummary,
} from '../app/lib/doctor-status'
import { CHANGE_HISTORY } from '../app/lib/change-history'

const CLASSIFICATIONS = new Set([
  'login',
  'publik-login',
  'publik',
  'publik-callback',
  'cron-secret',
  'dev-test',
  'legacy-review',
])

describe('inventaris akses (Fase A)', () => {
  it('semua route API terdaftar unik dengan klasifikasi dikenal', () => {
    const paths = ACCESS_INVENTORY.routes.map((r) => r.path)
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths.length).toBeGreaterThanOrEqual(195)
    for (const r of ACCESS_INVENTORY.routes) {
      expect(CLASSIFICATIONS.has(r.classification), `${r.path} -> ${r.classification}`).toBe(true)
    }
  })

  it('endpoint Doctor adalah route login terproteksi (super-admin di handler)', () => {
    for (const p of ['/api/doctor/status', '/api/doctor/repair']) {
      const route = ACCESS_INVENTORY.routes.find((r) => r.path === p)
      expect(route, p).toBeTruthy()
      expect(route?.classification).toBe('login')
      expect(route?.authDetected).toBe(true)
    }
  })

  it('halaman root tercatat sebagai "/" (format path lintas Windows/Linux)', () => {
    const root = ACCESS_INVENTORY.pages.find((x) => x.path === '/')
    expect(root).toBeTruthy()
    expect(ACCESS_INVENTORY.pages.some((x) => x.path.includes('\\'))).toBe(false)
    expect(ACCESS_INVENTORY.routes.some((x) => x.path.includes('\\'))).toBe(false)
  })

  it('halaman Doctor & Histori memakai PageHeader', () => {
    for (const p of ['/dashboard/doctor', '/dashboard/histori']) {
      const page = ACCESS_INVENTORY.pages.find((x) => x.path === p)
      expect(page, p).toBeTruthy()
      expect(page?.usesPageHeader).toBe(true)
    }
  })

  it('legacy-review dibekukan apa adanya (tidak ada yang menyamar terproteksi)', () => {
    const legacy = ACCESS_INVENTORY.routes.filter((r) => r.classification === 'legacy-review')
    expect(legacy.length).toBeGreaterThan(0)
    for (const r of legacy) expect(r.authDetected).toBe(false)
    // endpoint yang secara sadar dibiarkan sementara tetap tercatat di legacy
    expect(legacy.map((r) => r.path)).toContain('/api/parts-catalog/share-all-public')
  })
})

describe('doctor-status', () => {
  it('envPresence hanya mengembalikan boolean, tidak ada nilai', () => {
    const out = envPresence({ NEXT_PUBLIC_SUPABASE_URL: 'https://rahasia', GDRIVE_FOLDER_ID: ' ' })
    expect(out.NEXT_PUBLIC_SUPABASE_URL).toBe(true)
    expect(out.GDRIVE_FOLDER_ID).toBe(false)
    // SUPABASE_URL tidak dipakai kode (hanya NEXT_PUBLIC_SUPABASE_URL) — tidak boleh tampil sebagai env wajib yang "kosong"
    expect(REQUIRED_ENV_VARS).not.toContain('SUPABASE_URL')
    expect(Object.values(out).every((v) => typeof v === 'boolean')).toBe(true)
    expect(JSON.stringify(out)).not.toContain('rahasia')
  })

  it('production selalu read-only; non-production dev-write', () => {
    expect(buildDoctorStatus({ env: {}, nodeEnv: 'production' }).repairMode).toBe('read-only')
    expect(buildDoctorStatus({ env: {}, nodeEnv: 'development' }).repairMode).toBe('dev-write')
  })

  it('ringkasan inventaris konsisten dengan data', () => {
    const s = inventorySummary()
    expect(s.totalRoutes).toBe(ACCESS_INVENTORY.routes.length)
    expect(s.legacyReviewCount).toBe(s.legacyReviewRoutes.length)
    expect(REQUIRED_ENV_VARS).toContain('SUPABASE_SERVICE_ROLE_KEY')
  })

  it('navigasi mobile menerima menusLengkap (Doctor/Histori tampil di HP utk Super Admin)', () => {
    const src = readFileSync(join(process.cwd(), 'app/dashboard/layout.tsx'), 'utf8')
    expect(src).toMatch(/<MobileBottomNav\s+menus=\{menusLengkap\}/)
    expect(src).toContain("menu_key: 'doctor'")
    expect(src).toContain("menu_key: 'histori_perubahan'")
  })
})

describe('histori perubahan', () => {
  it('urut menurun berdasarkan tanggal, id unik', () => {
    const dates = CHANGE_HISTORY.map((e) => e.tanggal)
    expect(dates).toEqual([...dates].sort().reverse())
    expect(new Set(CHANGE_HISTORY.map((e) => e.id)).size).toBe(CHANGE_HISTORY.length)
  })

  it('perubahan shift yang sudah live tercatat', () => {
    const live = CHANGE_HISTORY.filter((e) => e.status === 'live')
    expect(live.some((e) => e.id === '2026-12-30-shift-boundary')).toBe(true)
  })
})
