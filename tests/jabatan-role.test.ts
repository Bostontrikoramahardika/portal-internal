import { describe, expect, it } from 'vitest';
import {
  bacaJabatan,
  daftarJabatanBaku,
  periksaJabatan,
  roleUntukJabatan,
} from '@/app/lib/jabatan-role';

describe('bacaJabatan — jabatan baku dan role', () => {
  it('"Production GL" dan variasinya menjadi GL Produksi', () => {
    for (const t of ['Production GL', 'GL Produksi', 'prod gl', 'GL Prod', 'Group Leader Produksi']) {
      const r = bacaJabatan(t);
      expect(r?.baku, t).toBe('Production GL');
      expect(r?.role, t).toBe('gl_produksi');
      expect(r?.departemen, t).toBe('Produksi');
    }
  });

  it('"Plant GL" tidak tertukar dengan Production GL', () => {
    expect(bacaJabatan('GL Plant')?.baku).toBe('Plant GL');
    expect(roleUntukJabatan('plant gl')).toBe('gl_plant');
  });

  it('site leader: PJO, Deputy PJO, HRGA, SHE', () => {
    expect(roleUntukJabatan('PJO')).toBe('pjo_site');
    expect(roleUntukJabatan('Deputy PJO')).toBe('pjo_site');
    expect(roleUntukJabatan('HRD')).toBe('hr_site');
    expect(bacaJabatan('SHE Officer')?.baku).toBe('SHE Officer');
    expect(roleUntukJabatan('HSE')).toBe('she_site');
  });

  it('team plant: mechanic/welder/helper/electric', () => {
    expect(roleUntukJabatan('Mekanik A2B')).toBe('plant_team');
    expect(bacaJabatan('Welder')?.baku).toBe('Welder');
    expect(bacaJabatan('Helper')?.baku).toBe('Helper Plant');
    expect(bacaJabatan('Electrician')?.baku).toBe('Electric');
  });

  it('operator spesifik didahulukan atas operator generik', () => {
    expect(bacaJabatan('Operator Excavator')?.baku).toBe('Operator Excavator');
    expect(bacaJabatan('Operator PC200')?.baku).toBe('Operator Excavator');
    expect(bacaJabatan('Operator Dozer')?.baku).toBe('Operator Bulldozer');
    expect(bacaJabatan('Operator')?.baku).toBe('Operator');
    expect(bacaJabatan('Operator')?.role).toBeNull();
  });

  it('"Admin GL" tidak tertangkap aturan GL (pola berjangkar)', () => {
    const r = bacaJabatan('Admin GL');
    expect(r?.baku).toBe('Admin GL');
    expect(r?.role).toBeNull();
    expect(bacaJabatan('Admin Plant')?.baku).toBe('Admin GL');
  });

  it('"Business Development" SENGAJA tidak dipetakan (ambigu dengan direktur)', () => {
    expect(bacaJabatan('Business Development')).toBeNull();
    expect(bacaJabatan('Staff Bus Dev')?.role).toBe('business_dev');
    expect(bacaJabatan('Bus Dev')?.baku).toBe('Staff Bus Dev');
  });

  it('tulisan tak dikenal & kosong menghasilkan null (tidak mengarang)', () => {
    expect(bacaJabatan('Kepala Gudang Ajaib')).toBeNull();
    expect(bacaJabatan('')).toBeNull();
    expect(bacaJabatan(null)).toBeNull();
    expect(roleUntukJabatan('Kepala Gudang Ajaib')).toBeNull();
  });

  it('daftarJabatanBaku memuat jabatan baku tanpa duplikat nama', () => {
    const d = daftarJabatanBaku();
    expect(d).toContain('Production GL');
    expect(new Set(d).size).toBe(d.length);
  });
});

describe('periksaJabatan', () => {
  it('melaporkan jabatan & departemen yang berubah dari tulisan asli', () => {
    const r = periksaJabatan('gl produksi', 'Plant');
    expect(r.dikenali).toBe(true);
    expect(r.jabatan).toBe('Production GL');
    expect(r.departemen).toBe('Produksi');
    expect(r.jabatanBerubah).toBe(true);
    expect(r.departemenBerubah).toBe(true);
  });

  it('tidak melaporkan perubahan bila sudah baku', () => {
    const r = periksaJabatan('HRGA', 'HRGA');
    expect(r.jabatanBerubah).toBe(false);
    expect(r.departemenBerubah).toBe(false);
  });

  it('yang tidak dikenali tidak diubah apa pun', () => {
    const r = periksaJabatan('Jabatan Aneh', 'Produksi');
    expect(r.dikenali).toBe(false);
    expect(r.jabatan).toBeNull();
    expect(r.role).toBeNull();
    expect(r.jabatanBerubah).toBe(false);
  });
});
