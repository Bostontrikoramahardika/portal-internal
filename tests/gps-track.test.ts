import { describe, expect, it } from 'vitest'
import {
  addDaysToDateStr,
  computeTrackStats,
  isHrTrackRole,
  isWithinShiftWindow,
  normalizeRosterShift,
  shouldRecordTrackPoint,
  TRACK_MAX_GAP_MS,
} from '../app/lib/gps-track-core'

// Semua waktu uji dalam UTC; WITA = UTC+8.
// Jadi 2027-01-15T02:00Z = 15 Jan 10:00 WITA.
const at = (iso: string) => new Date(iso)
const D = '2027-01-15'

describe('gps-track: jendela shift berdasarkan roster', () => {
  it('SIANG: di dalam 05:00-16:59 WITA diterima, di luar ditolak', () => {
    const roster = { [D]: 'S' }
    expect(isWithinShiftWindow(at('2027-01-15T02:00:00Z'), roster)).toBe(true) // 10:00
    expect(isWithinShiftWindow(at('2027-01-14T21:00:00Z'), roster)).toBe(true) // 05:00 tepat
    expect(isWithinShiftWindow(at('2027-01-15T08:59:00Z'), roster)).toBe(true) // 16:59
    expect(isWithinShiftWindow(at('2027-01-15T09:00:00Z'), roster)).toBe(false) // 17:00
    expect(isWithinShiftWindow(at('2027-01-14T20:59:00Z'), roster)).toBe(false) // 04:59
  })

  it('MALAM: mulai 17:00 dan tumpah ke dini hari berikutnya sampai 04:59', () => {
    const roster = { [D]: 'M' }
    expect(isWithinShiftWindow(at('2027-01-15T02:00:00Z'), roster)).toBe(false) // 10:00
    expect(isWithinShiftWindow(at('2027-01-15T09:00:00Z'), roster)).toBe(true) // 17:00 tepat
    expect(isWithinShiftWindow(at('2027-01-15T12:00:00Z'), roster)).toBe(true) // 20:00
    expect(isWithinShiftWindow(at('2027-01-15T20:00:00Z'), roster)).toBe(true) // 16 Jan 04:00
    expect(isWithinShiftWindow(at('2027-01-15T20:59:00Z'), roster)).toBe(true) // 16 Jan 04:59
    expect(isWithinShiftWindow(at('2027-01-15T21:00:00Z'), roster)).toBe(false) // 16 Jan 05:00
  })

  it('kode kompensasi SCK/MCK mengikuti jendela SIANG/MALAM', () => {
    expect(isWithinShiftWindow(at('2027-01-15T02:00:00Z'), { [D]: 'SCK' })).toBe(true)
    expect(isWithinShiftWindow(at('2027-01-15T12:00:00Z'), { [D]: 'MCK' })).toBe(true)
    expect(isWithinShiftWindow(at('2027-01-15T02:00:00Z'), { [D]: 'MCK' })).toBe(false)
  })

  it('OFF/CUTI/tanpa roster: tidak pernah direkam', () => {
    const siang = at('2027-01-15T02:00:00Z')
    expect(isWithinShiftWindow(siang, { [D]: 'OFF' })).toBe(false)
    expect(isWithinShiftWindow(siang, { [D]: 'CR' })).toBe(false)
    expect(isWithinShiftWindow(siang, {})).toBe(false)
  })

  it('normalizeRosterShift mengenali kode kanonik dan legacy', () => {
    expect(normalizeRosterShift('S')).toBe('SIANG')
    expect(normalizeRosterShift('s')).toBe('SIANG')
    expect(normalizeRosterShift('SIANG')).toBe('SIANG')
    expect(normalizeRosterShift('P')).toBe('SIANG')
    expect(normalizeRosterShift('M')).toBe('MALAM')
    expect(normalizeRosterShift('NS')).toBe('MALAM')
    expect(normalizeRosterShift('MALAM')).toBe('MALAM')
    expect(normalizeRosterShift('OFF')).toBeNull()
    expect(normalizeRosterShift('CUTI')).toBeNull()
    expect(normalizeRosterShift('')).toBeNull()
    expect(normalizeRosterShift(null)).toBeNull()
  })

  it('addDaysToDateStr melintasi akhir bulan/tahun dengan benar', () => {
    expect(addDaysToDateStr('2027-01-31', 1)).toBe('2027-02-01')
    expect(addDaysToDateStr('2027-03-01', -1)).toBe('2027-02-28')
    expect(addDaysToDateStr('2027-01-01', -1)).toBe('2026-12-31')
  })
})

describe('gps-track: aturan perekaman titik', () => {
  const base = { latitude: -3.286843, longitude: 114.583, recordedAtMs: 1_000_000 }

  it('titik pertama selalu direkam', () => {
    expect(shouldRecordTrackPoint(null, { ...base, accuracy: 50 })).toBe(true)
  })

  it('fix terlalu kasar (akurasi > 1000 m) tidak dipakai', () => {
    expect(shouldRecordTrackPoint(null, { ...base, accuracy: 1500 })).toBe(false)
    expect(shouldRecordTrackPoint(null, { ...base, accuracy: NaN })).toBe(false)
  })

  it('diam di tempat: tidak direkam sebelum 5 menit', () => {
    const next = { ...base, accuracy: 20, recordedAtMs: base.recordedAtMs + 60_000 }
    expect(shouldRecordTrackPoint(base, next)).toBe(false)
  })

  it('diam lama: direkam sebagai penanda kehadiran setelah >= 5 menit', () => {
    const next = {
      ...base,
      accuracy: 20,
      recordedAtMs: base.recordedAtMs + TRACK_MAX_GAP_MS,
    }
    expect(shouldRecordTrackPoint(base, next)).toBe(true)
  })

  it('berpindah < 30 m diabaikan, >= 30 m direkam', () => {
    const near = {
      latitude: base.latitude + 0.0001, // ~11 m
      longitude: base.longitude,
      accuracy: 20,
      recordedAtMs: base.recordedAtMs + 30_000,
    }
    const far = {
      latitude: base.latitude + 0.0005, // ~56 m
      longitude: base.longitude,
      accuracy: 20,
      recordedAtMs: base.recordedAtMs + 30_000,
    }
    expect(shouldRecordTrackPoint(base, near)).toBe(false)
    expect(shouldRecordTrackPoint(base, far)).toBe(true)
  })
})

describe('gps-track: statistik track', () => {
  it('menjumlahkan jarak antar titik berurutan (urutan input bebas)', () => {
    const pts = [
      { latitude: 0.002, longitude: 0, recorded_at: '2027-01-15T03:00:00Z' },
      { latitude: 0, longitude: 0, recorded_at: '2027-01-15T01:00:00Z' },
      { latitude: 0.001, longitude: 0, recorded_at: '2027-01-15T02:00:00Z' },
    ]
    const stats = computeTrackStats(pts)
    expect(stats.pointCount).toBe(3)
    expect(stats.totalDistanceM).toBeGreaterThan(210) // 2 x ~111 m
    expect(stats.totalDistanceM).toBeLessThan(235)
    expect(stats.firstAt).toBe('2027-01-15T01:00:00.000Z')
    expect(stats.lastAt).toBe('2027-01-15T03:00:00.000Z')
    expect(stats.durationSec).toBe(7200)
  })

  it('track kosong menghasilkan statistik nol', () => {
    const stats = computeTrackStats([])
    expect(stats).toEqual({
      totalDistanceM: 0,
      pointCount: 0,
      firstAt: null,
      lastAt: null,
      durationSec: 0,
    })
  })
})

describe('gps-track: hak akses HR', () => {
  it('HR dan Super Admin boleh, karyawan biasa tidak', () => {
    expect(isHrTrackRole(['hr_site'])).toBe(true)
    expect(isHrTrackRole(['HR_HO'])).toBe(true)
    expect(isHrTrackRole(['hrga_site'])).toBe(true)
    expect(isHrTrackRole(['karyawan'])).toBe(false)
    expect(isHrTrackRole(['gl_plant'])).toBe(false)
    expect(isHrTrackRole([], true)).toBe(true)
    expect(isHrTrackRole(null)).toBe(false)
  })
})
