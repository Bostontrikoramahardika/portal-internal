// app/lib/absensi-kode.ts
// ═══════════════════════════════════════════════════════════════
// SATU SUMBER PERHITUNGAN KODE ABSENSI
//
// Dipakai bersama oleh:
//   1. app/api/attendance/matrix/route.ts   → tampilan Manajemen Absensi
//   2. app/api/export-absensi-matrix/route.ts → file Excel "Excel Matrix"
//
// Tujuan: isi Excel TIDAK BOLEH beda dengan yang terlihat di aplikasi.
// Kalau aturan kode berubah, ubah di SINI saja.
// ═══════════════════════════════════════════════════════════════

export function tglKey(d: any): string {
  if (!d) return ''
  if (typeof d === 'string') return d.split('T')[0].split('+')[0].trim()
  if (d instanceof Date) return d.toISOString().split('T')[0]
  return String(d).split('T')[0]
}

export function normNama(s: any): string {
  return String(s || '').trim().toUpperCase()
}

export function normNamaRapat(s: any): string {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function isJabatanOperator(jabatan: any): boolean {
  return /operator/i.test(String(jabatan || ''))
}

export function grupAbsensi(departemen: any, jabatan: any): string {
  const d = String(departemen || '').trim()
  if (d === 'Staff' || d === 'Plant' || d === 'Operator') return d
  const j = String(jabatan || '').toLowerCase()
  if (/operator/.test(j)) return 'Operator'
  if (/mekanik|mechanic|welder|tyreman|helper plant|admin plant|plant gl/.test(j)) return 'Plant'
  if (/pjo|hrga|she|planner|site admin|admin gl|admin ho|staff|logistic|driver lv/.test(j)) return 'Staff'
  return d || 'Lainnya'
}

export function karyawanSampah(emp: any): boolean {
  const nama = String(emp?.nama || '').trim()
  const nrp = String(emp?.nrp || '').trim()
  if (!nama || /^#/.test(nama) || /#NAME|#REF|#N\/A/i.test(nama)) return true
  if (!nrp || !/^[A-Za-z0-9]+$/.test(nrp)) return true
  return false
}

/** NRP tanpa awalan B — dipakai untuk menggabungkan baris kembar. */
export function intiNrp(nrp: any): string {
  return String(nrp || '').trim().toUpperCase().replace(/^B/, '')
}

export function kodeDariShiftTs(shift: any): 'DS' | 'NS' {
  const s = String(shift ?? '').trim().toUpperCase()
  if (s === '2' || s === 'NS' || s === 'M' || s.includes('MALAM') || s.includes('NIGHT')) return 'NS'
  return 'DS'
}

export type TipeCell = 'roster' | 'actual' | 'empty' | 'future' | 'resigned'

/**
 * ATURAN TUNGGAL penentu kode satu sel (satu orang, satu tanggal).
 * Urutan prioritas:
 *   1. setelah tanggal resign        → kosong
 *   2. kode manual di keterangan absensi ([MANUAL:XX])
 *   3. status absensi (HADIR/ALFA/IZIN/SAKIT/CUTI/LIBUR/…) 
 *   4. tercatat di TS Opt            → DS / NS
 *   5. kode roster (OFF/CR/CT/ID/SCK/MCK/TR/LV)
 *   6. ada jam masuk                 → DS/NS (operator: DW/NW)
 *   7. roster S/M tanpa absensi      → A
 */
/**
 * Jam masuk (WITA) menentukan SIANG atau MALAM.
 * Aturan baku perusahaan: shift SIANG mulai 06:00, shift MALAM mulai 18:00.
 * Karyawan yang absen lebih awal (mis. 05:30 untuk shift siang atau 17:30
 * untuk shift malam) terhitung sebagai shift YANG AKAN DATANG, jadi
 * window klasifikasinya:
 *  - 05:00 - 16:59 -> SIANG
 *  - 17:00 - 04:59 -> MALAM
 * HARUS sama dengan detectShiftFromClockIn di app/lib/timezone.ts
 * (dipakai route clock-in) agar tampilan tidak beda dengan data tersimpan.
 * Kolom shift di database TIDAK dipakai lagi karena sering tidak cocok
 * dengan jam masuk sebenarnya.
 */
export function isShiftMalam(clockIn: any, shiftCadangan: any = null): boolean {
  const iso = String(clockIn || '')
  const d = new Date(iso)
  if (iso && !Number.isNaN(d.getTime())) {
    const jam = Number(d.toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Makassar', hour: '2-digit', hour12: false,
    }).slice(0, 2))
    if (!Number.isNaN(jam)) return jam >= 17 || jam < 5
  }
  const s = String(shiftCadangan || '').toUpperCase()
  return s === 'MALAM' || s === 'NS' || s === 'M' || s === 'N'
}

/** Jam masuk dalam WITA, format HH:MM (dipakai Excel & detail). */
export function jamSite(iso: any): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', hour12: false,
  }).slice(0, 5)
}

/**
 * Satu orang satu tanggal bisa punya beberapa baris attendance (beda shift).
 * Fungsi ini memilih SATU baris yang paling benar, dengan urutan:
 *   1. baris yang punya koreksi HR   ([KOREKSI:..] / [MANUAL:..])
 *   2. baris yang punya jam masuk
 *   3. baris yang paling baru diubah
 * Dipakai SEMUA pembaca (tampilan, export Excel, import) supaya tidak ada
 * lagi sel yang "balik ke awal" karena baris lain menang.
 */
export function pilihAttBaris(list: any[]): any {
  if (!list || !list.length) return null
  const skor = (a: any) => {
    const ket = String(a?.keterangan || '')
    let n = 0
    if (/\[(?:KOREKSI|MANUAL):[A-Za-z]+\]/i.test(ket)) n += 100
    if (a?.clock_in) n += 10
    if (a?.clock_out) n += 1
    return n
  }
  return [...list].sort((a, b) => {
    const d = skor(b) - skor(a)
    if (d !== 0) return d
    const t = String(b?.updated_at || '').localeCompare(String(a?.updated_at || ''))
    return t
  })[0]
}

export function konversiCell(
  rosterShift: string | null,
  att: any,
  isFuture: boolean = false,
  isAfterResign: boolean = false,
  tsOptKode: 'DS' | 'NS' | null = null,
  isOperator: boolean = false,
  evidenKode: string | null = null
): { code: string; type: TipeCell } {
  const roster = (rosterShift || '').toUpperCase().trim()

  if (isAfterResign) {
    return { code: '', type: 'resigned' }
  }

  // ── 1. KOREKSI HR = FINAL ──
  // Dua sumber: panel Simpan Semua di aplikasi ([KOREKSI:..]) dan
  // Import Koreksi dari Excel ([MANUAL:..]). Keduanya adalah keputusan HR
  // dan selalu menang atas jam masuk, revisi karyawan, maupun roster.
  if (att) {
    const dariHr = String(att.keterangan || '').match(
      /\[(?:KOREKSI|MANUAL):(DS|NS|DW|NW|SCK|MCK|S|I|IR|A|OFF|CR|CT|ID|TR|LV)\]/i
    )
    if (dariHr) {
      return { code: dariHr[1].toUpperCase(), type: 'actual' }
    }
  }

  // ── 2. REVISI ABSEN YANG SUDAH DISETUJUI GL ──
  // Sakit / izin yang sudah di-approve atasan mengalahkan jam masuk
  // (mis. karyawan sudah clock-in lalu mengajukan surat sakit dan disetujui).
  if (evidenKode) {
    return { code: String(evidenKode).toUpperCase(), type: 'actual' }
  }

  // ── 3. JAM MASUK ASLI ──
  // Kode OFF/CR/CT dari roster tidak boleh menutupi orang yang clock-in.
  if (att?.clock_in) {
    const malam = isShiftMalam(att.clock_in, att.shift)
    if (isOperator) return { code: malam ? 'NW' : 'DW', type: 'actual' }
    return { code: malam ? 'NS' : 'DS', type: 'actual' }
  }

  // Tanggal yang BELUM TERJADI selalu menampilkan roster.
  // Tidak boleh ada data attendance (sisa import/entri salah) yang menutupinya.
  if (isFuture) {
    if (['OFF', 'CR', 'CT', 'ID', 'SCK', 'MCK', 'TR', 'LV', 'S', 'M'].includes(roster)) {
      return { code: roster, type: 'future' }
    }
    return { code: '-', type: 'future' }
  }

  if (att) {
    const status = (att.status || '').toUpperCase().trim()
    const KODE_MANUAL: Record<string, string> = {
      DS: 'DS', NS: 'NS', DW: 'DW', NW: 'NW',
      S: 'S', SAKIT: 'S',
      I: 'I', IZIN: 'I',
      IR: 'IR', IZIN_RESMI: 'IR',
      CT: 'CT', CUTI: 'CT',
      CR: 'CR',
      ID: 'ID', INDUKSI: 'ID',
      TR: 'TR', TRAINING: 'TR',
      A: 'A', ALPHA: 'A', ALFA: 'A',
      OFF: 'OFF', LIBUR: 'OFF',
      LV: 'LV',
    }
    if (KODE_MANUAL[status]) {
      return { code: KODE_MANUAL[status], type: 'actual' }
    }
  }

  // Tercatat di TS Opt = masuk dan kerja → DS/NS (tidak wajib clock-in)
  if (tsOptKode) {
    return { code: tsOptKode, type: isFuture ? 'future' : 'actual' }
  }

  if (['OFF', 'CR', 'CT', 'ID', 'SCK', 'MCK', 'TR', 'LV'].includes(roster)) {
    return { code: roster, type: 'roster' }
  }

  const statusA = (att?.status || '').toUpperCase()
  if (statusA === 'ALFA' || statusA === 'A') return { code: 'A', type: 'actual' }
  if (roster === 'S' || roster === 'M') return { code: 'A', type: 'actual' }

  return { code: '-', type: 'empty' }
}
