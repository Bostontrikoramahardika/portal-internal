import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  isSuperAdmin,
} from '@/app/lib/permissions';
import { extractDriveFileId, toMcuDownloadUrl } from '@/app/lib/drive-url';
import { logError, logWarn } from '@/app/lib/log';

describe('permissions', () => {
  const user = { permissions: ['karyawan_edit', 'absensi_approve'] };

  it('super admin selalu lolos semua pemeriksaan', () => {
    const sa = { is_super_admin: true };
    expect(hasPermission(sa, 'apa_aja')).toBe(true);
    expect(hasAnyPermission(sa, ['x'])).toBe(true);
    expect(hasAllPermissions(sa, ['x', 'y'])).toBe(true);
    expect(isSuperAdmin(sa)).toBe(true);
  });

  it('user biasa dicek dari array permissions-nya', () => {
    expect(hasPermission(user, 'karyawan_edit')).toBe(true);
    expect(hasPermission(user, 'karyawan_delete')).toBe(false);
    expect(hasAnyPermission(user, ['hapus', 'absensi_approve'])).toBe(true);
    expect(hasAllPermissions(user, ['karyawan_edit', 'absensi_approve'])).toBe(true);
    expect(hasAllPermissions(user, ['karyawan_edit', 'hapus'])).toBe(false);
    expect(isSuperAdmin(user)).toBe(false);
  });

  it('user null/kosong ditolak', () => {
    expect(hasPermission(null, 'karyawan_edit')).toBe(false);
    expect(hasPermission(undefined, 'karyawan_edit')).toBe(false);
    expect(hasPermission({}, 'karyawan_edit')).toBe(false);
    expect(isSuperAdmin(null)).toBe(false);
  });
});

describe('drive-url (FASE 0: link Drive lama -> proxy MCU)', () => {
  it('mengubah link file/drive menjadi path proxy', () => {
    expect(toMcuDownloadUrl('https://drive.google.com/file/d/ABC123_-x/view?usp=drivesdk'))
      .toBe('/api/mcu/download/ABC123_-x');
  });

  it('mengubah link thumbnail?id= menjadi path proxy', () => {
    expect(toMcuDownloadUrl('https://drive.google.com/thumbnail?id=XYZ9&sz=w2000'))
      .toBe('/api/mcu/download/XYZ9');
  });

  it('URL non-Drive (Supabase) dan yang sudah proxy dibiarkan', () => {
    const supa = 'https://abc.supabase.co/storage/v1/object/public/mcu-photos/a.jpg';
    expect(toMcuDownloadUrl(supa)).toBe(supa);
    expect(toMcuDownloadUrl('/api/mcu/download/ALREADY1')).toBe('/api/mcu/download/ALREADY1');
  });

  it('input kosong menghasilkan string kosong', () => {
    expect(toMcuDownloadUrl('')).toBe('');
    expect(toMcuDownloadUrl(null)).toBe('');
    expect(toMcuDownloadUrl(undefined)).toBe('');
  });

  it('extractDriveFileId hanya mengekstrak dari domain Drive', () => {
    expect(extractDriveFileId('https://drive.google.com/file/d/ABC/view')).toBe('ABC');
    expect(extractDriveFileId('https://x.supabase.co/file/d/nope')).toBeNull();
    expect(extractDriveFileId('')).toBeNull();
  });
});

describe('log (FASE 1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logWarn menulis prefix konteks ke console.warn', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const err = new Error('uji');
    logWarn('konteks-uji', err);
    expect(spy).toHaveBeenCalledWith('[BTM][WARN][konteks-uji]', err);
  });

  it('logError menulis prefix konteks ke console.error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logError('konteks-error');
    expect(spy).toHaveBeenCalledWith('[BTM][ERROR][konteks-error]', '');
  });
});
