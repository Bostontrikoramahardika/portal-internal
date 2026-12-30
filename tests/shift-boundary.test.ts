import { describe, expect, it } from 'vitest';
import { isShiftMalam } from '@/app/lib/absensi-kode';
import { inferShiftFromInput } from '@/app/lib/attendance-corrections';
import { detectShiftFromClockIn } from '@/app/lib/timezone';

// Aturan baku perusahaan (konfirmasi user, Des 2026):
//  - Shift SIANG mulai absen pukul 06:00 WITA
//  - Shift MALAM mulai absen pukul 18:00 WITA
//  - Absen lebih awal (setengah 6) terhitung shift YANG AKAN DATANG:
//    05:00-05:59 -> SIANG hari ini, 17:00-17:59 -> MALAM hari ini.
// Semua penentu shift dari jam harus memakai window yang sama:
// SIANG 05:00-16:59, MALAM 17:00-04:59 (waktu site/WITA).

const WITA = 'Asia/Makassar';

/** ISO UTC untuk jam WITA tertentu pada 2026-11-01. */
function isoWita(jamWita: number, menit = 0): string {
  return new Date(Date.UTC(2026, 10, 1, jamWita - 8, menit)).toISOString();
}

describe('kasus yang dilaporkan: absen setengah 6', () => {
  it('05:30 WITA terhitung SIANG (bukan shift lain)', () => {
    const t = isoWita(5, 30);
    expect(detectShiftFromClockIn(t, WITA)).toBe('SIANG');
    expect(isShiftMalam(t)).toBe(false);
    expect(inferShiftFromInput({ requestedClockIn: '05:30:00' })).toBe('SIANG');
  });

  it('17:30 WITA terhitung MALAM', () => {
    const t = isoWita(17, 30);
    expect(detectShiftFromClockIn(t, WITA)).toBe('MALAM');
    expect(isShiftMalam(t)).toBe(true);
    expect(inferShiftFromInput({ requestedClockIn: '17:30:00' })).toBe('MALAM');
  });
});

describe('semua penentu shift sepakat untuk setiap jam', () => {
  it('detectShiftFromClockIn == isShiftMalam == inferShiftFromInput(clock-in)', () => {
    for (let jam = 0; jam < 24; jam++) {
      const expected = jam >= 5 && jam < 17 ? 'SIANG' : 'MALAM';
      const t = isoWita(jam, 0);
      expect(detectShiftFromClockIn(t, WITA), `jam ${jam}`).toBe(expected);
      expect(isShiftMalam(t) ? 'MALAM' : 'SIANG', `jam ${jam}`).toBe(expected);
      const hh = String(jam).padStart(2, '0');
      expect(
        inferShiftFromInput({ requestedClockIn: `${hh}:00:00` }),
        `jam ${jam}`,
      ).toBe(expected);
    }
  });

  it('batas tepat: 04:59 MALAM, 05:00 SIANG, 16:59 SIANG, 17:00 MALAM', () => {
    expect(detectShiftFromClockIn(isoWita(4, 59), WITA)).toBe('MALAM');
    expect(detectShiftFromClockIn(isoWita(5, 0), WITA)).toBe('SIANG');
    expect(detectShiftFromClockIn(isoWita(16, 59), WITA)).toBe('SIANG');
    expect(detectShiftFromClockIn(isoWita(17, 0), WITA)).toBe('MALAM');
  });
});

describe('inferShiftFromInput — prioritas & basis jam pulang', () => {
  it('shift yang sudah ada / diminta selalu didahulukan', () => {
    expect(inferShiftFromInput({ existingShift: 'MALAM', requestedClockIn: '05:30:00' })).toBe('MALAM');
    expect(inferShiftFromInput({ requestedShift: 'SIANG', requestedClockIn: '17:30:00' })).toBe('SIANG');
  });

  it('tanpa data apa pun menghasilkan null (pemanggil wajib meminta shift)', () => {
    expect(inferShiftFromInput({})).toBeNull();
  });

  it('hanya jam pulang: sore (>=12) SIANG, dini hari/pagi (<12) MALAM', () => {
    expect(inferShiftFromInput({ requestedClockOut: '17:00:00' })).toBe('SIANG');
    expect(inferShiftFromInput({ requestedClockOut: '05:00:00' })).toBe('MALAM');
    expect(inferShiftFromInput({ requestedClockOut: '06:30:00' })).toBe('MALAM');
  });

  it('jam masuk didahulukan atas jam pulang bila keduanya ada', () => {
    expect(
      inferShiftFromInput({ requestedClockIn: '05:30:00', requestedClockOut: '17:00:00' }),
    ).toBe('SIANG');
  });
});
