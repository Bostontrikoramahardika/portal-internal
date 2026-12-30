import { describe, expect, it } from 'vitest';
import {
  grupAbsensi,
  intiNrp,
  isShiftMalam,
  jamSite,
  karyawanSampah,
  kodeDariShiftTs,
  konversiCell,
  normNamaRapat,
  pilihAttBaris,
  tglKey,
} from '@/app/lib/absensi-kode';

// Waktu uji memakai UTC. WITA = UTC+8 (Asia/Makassar, tanpa DST).
// Contoh: 07:00 UTC = 15:00 WITA.

describe('tglKey', () => {
  it('memotong string ISO menjadi tanggal saja', () => {
    expect(tglKey('2026-11-01T05:30:00+08:00')).toBe('2026-11-01');
    expect(tglKey('2026-11-01')).toBe('2026-11-01');
  });
  it('mengembalikan string kosong untuk nilai kosong', () => {
    expect(tglKey(null)).toBe('');
    expect(tglKey(undefined)).toBe('');
    expect(tglKey('')).toBe('');
  });
});

describe('normNamaRapat & intiNrp', () => {
  it('normNamaRapat membuang semua selain huruf/angka dan uppercase', () => {
    expect(normNamaRapat(' Budi - Santoso! ')).toBe('BUDISANTOSO');
  });
  it('intiNrp membuang awalan B saja di depan', () => {
    expect(intiNrp('B0530224')).toBe('0530224');
    expect(intiNrp(' 0530224 ')).toBe('0530224');
    expect(intiNrp('BB123')).toBe('B123');
  });
});

describe('grupAbsensi', () => {
  it('departemen Staff/Plant/Operator dipakai apa adanya', () => {
    expect(grupAbsensi('Staff', 'Operator X')).toBe('Staff');
    expect(grupAbsensi('Plant', 'Staff')).toBe('Plant');
  });
  it('jabatan operator/mekanik/staff menentukan grup bila departemen lain', () => {
    expect(grupAbsensi('Produksi', 'Operator Excavator')).toBe('Operator');
    expect(grupAbsensi('Produksi', 'Mekanik A2B')).toBe('Plant');
    expect(grupAbsensi('Produksi', 'HRGA')).toBe('Staff');
  });
  it('fallback ke departemen, lalu Lainnya', () => {
    expect(grupAbsensi('Produksi', 'Kepala Gudang')).toBe('Produksi');
    expect(grupAbsensi('', '')).toBe('Lainnya');
  });
});

describe('karyawanSampah', () => {
  it('menandai baris Excel sampah', () => {
    expect(karyawanSampah({ nama: '#NAME?', nrp: '123' })).toBe(true);
    expect(karyawanSampah({ nama: 'Budi', nrp: 'ABC-1' })).toBe(true);
    expect(karyawanSampah({ nama: '', nrp: '123' })).toBe(true);
    expect(karyawanSampah(null)).toBe(true);
  });
  it('baris valid bukan sampah', () => {
    expect(karyawanSampah({ nama: 'Budi Santoso', nrp: '0530224' })).toBe(false);
  });
});

describe('kodeDariShiftTs', () => {
  it('memetakan shift malam ke NS, selain itu DS', () => {
    expect(kodeDariShiftTs('2')).toBe('NS');
    expect(kodeDariShiftTs('NS')).toBe('NS');
    expect(kodeDariShiftTs('M')).toBe('NS');
    expect(kodeDariShiftTs('Shift Malam')).toBe('NS');
    expect(kodeDariShiftTs('1')).toBe('DS');
    expect(kodeDariShiftTs('DS')).toBe('DS');
    expect(kodeDariShiftTs(null)).toBe('DS');
  });
});

describe('isShiftMalam (baku: SIANG 05:00-16:59, MALAM 17:00-04:59 WITA)', () => {
  it('absen lebih awal terhitung shift yang akan datang (mulai 06:00 / 18:00)', () => {
    expect(isShiftMalam('2026-10-31T21:30:00.000Z')).toBe(false); // 05:30 WITA -> SIANG
    expect(isShiftMalam('2026-11-01T09:30:00.000Z')).toBe(true); // 17:30 WITA -> MALAM
  });
  it('batas 17:00 WITA mulai malam, 16:59 masih siang', () => {
    expect(isShiftMalam('2026-11-01T09:00:00.000Z')).toBe(true); // 17:00 WITA
    expect(isShiftMalam('2026-11-01T08:59:00.000Z')).toBe(false); // 16:59 WITA
    expect(isShiftMalam('2026-11-01T07:00:00.000Z')).toBe(false); // 15:00 WITA tetap SIANG
  });
  it('dini hari sampai 04:59 masih malam, 05:00 siang', () => {
    expect(isShiftMalam('2026-10-31T20:59:00.000Z')).toBe(true); // 04:59 WITA
    expect(isShiftMalam('2026-10-31T21:00:00.000Z')).toBe(false); // 05:00 WITA
  });
  it('fallback ke shiftCadangan bila jam tidak valid', () => {
    expect(isShiftMalam('tidak-valid', 'MALAM')).toBe(true);
    expect(isShiftMalam('', 'NS')).toBe(true);
    expect(isShiftMalam('', 'DS')).toBe(false);
    expect(isShiftMalam(null, null)).toBe(false);
  });
});

describe('jamSite', () => {
  it('mengonversi UTC ke HH:MM WITA', () => {
    expect(jamSite('2026-11-01T00:30:00.000Z')).toBe('08:30');
    expect(jamSite('2026-11-01T16:05:00.000Z')).toBe('00:05');
  });
  it('string kosong untuk input kosong/invalid', () => {
    expect(jamSite('')).toBe('');
    expect(jamSite('bukan-tanggal')).toBe('');
  });
});

describe('pilihAttBaris', () => {
  it('koreksi HR menang atas baris berjamtadi lebih baru', () => {
    const koreksi = { id: 1, keterangan: 'salah input [KOREKSI:S]', updated_at: '2026-11-01T00:00:00Z' };
    const berjamtadi = { id: 2, keterangan: '', clock_in: '2026-11-01T00:00:00Z', updated_at: '2026-11-02T00:00:00Z' };
    expect(pilihAttBaris([berjamtadi, koreksi])?.id).toBe(1);
  });
  it('baris berjam masuk menang atas baris tanpa jam yang lebih baru', () => {
    const a = { id: 1, clock_in: 'x', updated_at: '2026-11-01T00:00:00Z' };
    const b = { id: 2, updated_at: '2026-11-03T00:00:00Z' };
    expect(pilihAttBaris([b, a])?.id).toBe(1);
  });
  it('seri skor dimenangkan updated_at terbaru dan urutan asli tidak berubah', () => {
    const lama = { id: 1, updated_at: '2026-11-01T00:00:00Z' };
    const baru = { id: 2, updated_at: '2026-11-02T00:00:00Z' };
    const list = [lama, baru];
    expect(pilihAttBaris(list)?.id).toBe(2);
    expect(list.map((x) => x.id)).toEqual([1, 2]);
  });
  it('list kosong/null menghasilkan null', () => {
    expect(pilihAttBaris([])).toBeNull();
    expect(pilihAttBaris(null as any)).toBeNull();
  });
});

describe('konversiCell — urutan prioritas kode absensi', () => {
  const SIANG = '2026-11-01T00:00:00.000Z'; // 08:00 WITA
  const MALAM = '2026-11-01T09:00:00.000Z'; // 17:00 WITA

  it('1. setelah resign selalu kosong', () => {
    expect(konversiCell('S', { clock_in: SIANG }, false, true)).toEqual({ code: '', type: 'resigned' });
  });

  it('2. koreksi HR ([KOREKSI:]/[MANUAL:]) mengalahkan jam masuk & roster', () => {
    expect(konversiCell('S', { clock_in: MALAM, keterangan: '[KOREKSI:S]' })).toEqual({ code: 'S', type: 'actual' });
    expect(konversiCell('CR', { keterangan: 'hasil import [MANUAL:off]' })).toEqual({ code: 'OFF', type: 'actual' });
  });

  it('3. revisi GL yang disetujui (evidenKode) mengalahkan jam masuk', () => {
    expect(konversiCell('S', { clock_in: SIANG }, false, false, null, false, 's')).toEqual({ code: 'S', type: 'actual' });
  });

  it('4. jam masuk menentukan DS/NS, operator memakai DW/NW', () => {
    expect(konversiCell('OFF', { clock_in: SIANG })).toEqual({ code: 'DS', type: 'actual' });
    expect(konversiCell('OFF', { clock_in: MALAM })).toEqual({ code: 'NS', type: 'actual' });
    expect(konversiCell(null, { clock_in: SIANG }, false, false, null, true)).toEqual({ code: 'DW', type: 'actual' });
    expect(konversiCell(null, { clock_in: MALAM }, false, false, null, true)).toEqual({ code: 'NW', type: 'actual' });
  });

  it('5. tanggal masa depan selalu menampilkan roster (bukan sisa data)', () => {
    expect(konversiCell('OFF', { status: 'ALPHA' }, true)).toEqual({ code: 'OFF', type: 'future' });
    expect(konversiCell('XX', null, true)).toEqual({ code: '-', type: 'future' });
  });

  it('6. status manual pada attendance dipetakan ke kode pendek', () => {
    expect(konversiCell(null, { status: 'SAKIT' })?.code).toBe('S');
    expect(konversiCell(null, { status: 'cuti' })?.code).toBe('CT');
    expect(konversiCell(null, { status: 'ALFA' })?.code).toBe('A');
    expect(konversiCell(null, { status: 'LIBUR' })?.code).toBe('OFF');
  });

  it('7. TS Opt menghasilkan DS/NS bila tidak ada clock-in', () => {
    expect(konversiCell('S', null, false, false, 'DS')).toEqual({ code: 'DS', type: 'actual' });
    expect(konversiCell('S', null, false, false, 'NS')).toEqual({ code: 'NS', type: 'actual' });
  });

  it('8. roster OFF/CR/dll tampil; roster S/M tanpa absensi menjadi A; selain itu kosong', () => {
    expect(konversiCell('CR', null)).toEqual({ code: 'CR', type: 'roster' });
    expect(konversiCell('S', null)).toEqual({ code: 'A', type: 'actual' });
    expect(konversiCell('M', null)).toEqual({ code: 'A', type: 'actual' });
    expect(konversiCell(null, null)).toEqual({ code: '-', type: 'empty' });
  });
});
