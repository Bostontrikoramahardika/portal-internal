import { describe, expect, it } from 'vitest';
import {
  detectShiftFromClockIn,
  formatSiteDateID,
  formatSiteMonthYear,
  formatSiteTime,
  getLastDayOfMonth,
  getSiteDate,
  getSiteHour,
  getSiteMinute,
  getSiteMonth,
  getSiteYear,
} from '@/app/lib/timezone';

// CATATAN: modul ini memakai definisi shift SENDIRI (siang 05:00–16:59 site),
// berbeda ambang dari isShiftMalam di absensi-kode.ts (>=15:00 malam).
// Test ini mengunci perilaku masing-masing modul apa adanya;
// penyamaan definisi adalah keputusan bisnis terpisah.

describe('getSiteDate — tanggal mengikuti timezone site', () => {
  it('melewati tengah malam lebih dulu di WITA daripada WIB', () => {
    // 16:30 UTC = 00:30 WITA berikutnya, tetapi masih 23:30 WIB di hari yang sama
    expect(getSiteDate('2026-01-01T16:30:00.000Z', 'Asia/Makassar')).toBe('2026-01-02');
    expect(getSiteDate('2026-01-01T16:30:00.000Z', 'Asia/Jakarta')).toBe('2026-01-01');
  });
  it('default timezone adalah WITA', () => {
    expect(getSiteDate('2026-01-01T16:30:00.000Z')).toBe('2026-01-02');
  });
});

describe('getSiteHour & getSiteMinute', () => {
  it('tengah malam WITA terbaca 0 (bukan 24)', () => {
    expect(getSiteHour('2026-01-01T16:00:00.000Z', 'Asia/Makassar')).toBe(0);
    expect(getSiteHour('2026-01-01T16:00:00.000Z', 'Asia/Jakarta')).toBe(23);
  });
  it('menit mengikuti zona site', () => {
    expect(getSiteMinute('2026-01-01T00:07:00.000Z', 'Asia/Makassar')).toBe(7);
  });
});

describe('deteksi bulan/tahun site', () => {
  it('pergantian bulan mengikuti WITA', () => {
    // 16:30 UTC akhir bulan = awal bulan berikutnya di WITA
    expect(getSiteMonth('2026-01-31T16:30:00.000Z', 'Asia/Makassar')).toBe(2);
    expect(getSiteYear('2026-01-31T16:30:00.000Z', 'Asia/Makassar')).toBe(2026);
  });
});

describe('formatSiteTime', () => {
  it('format time dan date', () => {
    expect(formatSiteTime('2026-01-01T00:30:00.000Z', 'Asia/Makassar', 'time')).toBe('08:30');
    expect(formatSiteTime('2026-01-01T16:30:00.000Z', 'Asia/Makassar', 'date')).toBe('2026-01-02');
  });
  it('input kosong/invalid menghasilkan --:--', () => {
    expect(formatSiteTime(null)).toBe('--:--');
    expect(formatSiteTime('bukan-tanggal')).toBe('--:--');
  });
});

describe('format turunan', () => {
  it('formatSiteDateID memakai DD/MM/YYYY', () => {
    expect(formatSiteDateID('2026-01-02T00:30:00.000Z', 'Asia/Makassar')).toBe('02/01/2026');
  });
  it('formatSiteMonthYear memakai nama bulan Indonesia uppercase', () => {
    expect(formatSiteMonthYear('2026-07-15T00:30:00.000Z')).toBe('JULI 2026');
  });
});

describe('getLastDayOfMonth', () => {
  it('Februari kabisat vs non-kabisat dan bulan 31/30 hari', () => {
    expect(getLastDayOfMonth(2028, 2)).toBe('2028-02-29');
    expect(getLastDayOfMonth(2026, 2)).toBe('2026-02-28');
    expect(getLastDayOfMonth(2026, 1)).toBe('2026-01-31');
    expect(getLastDayOfMonth(2026, 4)).toBe('2026-04-30');
  });
});

describe('detectShiftFromClockIn (definisi timezone.ts: siang 05:00–16:59)', () => {
  it('siang di dalam rentang, malam di luar rentang', () => {
    expect(detectShiftFromClockIn('2026-01-01T00:30:00.000Z')).toBe('SIANG'); // 08:30 WITA
    expect(detectShiftFromClockIn('2026-01-01T08:30:00.000Z')).toBe('SIANG'); // 16:30 WITA
    expect(detectShiftFromClockIn('2026-01-01T09:00:00.000Z')).toBe('MALAM'); // 17:00 WITA
    expect(detectShiftFromClockIn('2026-01-01T20:00:00.000Z')).toBe('MALAM'); // 04:00 WITA
  });
});
