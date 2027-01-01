import { describe, expect, it } from 'vitest'
import {
  calculateDistance,
  effectiveDistance,
  sanitizeAccuracy,
  GPS_ACCURACY_TOLERANCE_MAX_M,
} from '../app/lib/gps-distance'

describe('gps-distance (validasi radius clock-in/out)', () => {
  it('haversine: titik yang sama berjarak 0', () => {
    expect(calculateDistance(-3.286843, 114.583, -3.286843, 114.583)).toBe(0)
  })

  it('haversine: selisih 0.001 derajat latitude ≈ 111 m', () => {
    expect(calculateDistance(0, 0, 0.001, 0)).toBeCloseTo(111.2, 0)
  })

  it('tanpa akurasi, jarak efektif = jarak apa adanya (perilaku lama)', () => {
    expect(effectiveDistance(250)).toBe(250)
    expect(effectiveDistance(250, 0)).toBe(250)
    expect(effectiveDistance(250, null)).toBe(250)
    expect(effectiveDistance(250, undefined)).toBe(250)
  })

  it('fix kasar di titik site diterima: jarak 250m dengan akurasi ±300m → efektif 0', () => {
    // Karyawan sudah di site, tapi GPS melaporkan titik 250m jauhnya
    // dengan ketidakpastian ±300m — lingkaran akurasinya menyentuh site.
    expect(effectiveDistance(250, 300)).toBe(0)
  })

  it('toleransi dibatasi 500m: tidak bisa menutupi jarak jauh', () => {
    expect(GPS_ACCURACY_TOLERANCE_MAX_M).toBe(500)
    // 2 km jauhnya dengan akurasi ±3 km (fix seluler kasar) tetap jauh
    expect(effectiveDistance(2000, 3000)).toBe(1500)
  })

  it('sanitizeAccuracy menolak nilai tidak valid', () => {
    expect(sanitizeAccuracy(85)).toBe(85)
    expect(sanitizeAccuracy(0)).toBe(0)
    expect(sanitizeAccuracy(-10)).toBe(0)
    expect(sanitizeAccuracy(NaN)).toBe(0)
    expect(sanitizeAccuracy(Infinity)).toBe(0)
    expect(sanitizeAccuracy('85')).toBe(0)
    expect(sanitizeAccuracy(undefined)).toBe(0)
    expect(sanitizeAccuracy(null)).toBe(0)
  })
})
