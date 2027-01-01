// app/api/gps/track-detail/route.ts
// Detail track satu karyawan pada satu tanggal: semua titik terurut waktu
// + statistik (jarak total, jumlah titik, rentang waktu). Khusus HR & Super Admin.

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/lib/auth'
import { supabaseAdmin } from '@/app/lib/supabase-admin'
import { ambilSemua } from '@/app/lib/supabase-paginate'
import { computeTrackStats, isHrTrackRole } from '@/app/lib/gps-track-core'

export async function GET(request: NextRequest) {
  const token = request.cookies.get('session_token')?.value
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const session = await getSession(token)
  if (!session) return NextResponse.json({ error: 'Session expired' }, { status: 401 })

  if (!isHrTrackRole(session.roles, session.is_super_admin)) {
    return NextResponse.json(
      { error: 'Akses khusus HR & Super Admin' },
      { status: 403 },
    )
  }

  const nrp = (request.nextUrl.searchParams.get('nrp') || '').trim()
  const date = request.nextUrl.searchParams.get('date') || ''
  if (!nrp || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: 'Parameter nrp dan date=YYYY-MM-DD wajib diisi' },
      { status: 400 },
    )
  }

  let points: any[]
  try {
    points = await ambilSemua(
      supabaseAdmin,
      'gps_track_points',
      'latitude,longitude,accuracy_m,recorded_at',
      (q) => q.eq('nrp', nrp).eq('tanggal', date),
      ['recorded_at'],
    )
  } catch (e: any) {
    console.error('[gps/track-detail]', e?.message)
    if (String(e?.message || '').includes('gps_track_points')) {
      return NextResponse.json(
        {
          error:
            'Tabel gps_track_points belum dibuat. Jalankan SQL GPS Track di Supabase.',
        },
        { status: 503 },
      )
    }
    return NextResponse.json({ error: 'Gagal membaca GPS Track' }, { status: 500 })
  }

  // Karyawan bisa tersimpan dengan varian nol di depan pada NRP.
  const nrpVariants = [nrp, nrp.startsWith('0') ? nrp.slice(1) : '0' + nrp]
  let employee: any = null
  for (const v of nrpVariants) {
    const { data } = await supabaseAdmin
      .from('employees')
      .select('nrp,nama,jabatan,departemen,site')
      .eq('nrp', v)
      .maybeSingle()
    if (data) {
      employee = data
      break
    }
  }

  const stats = computeTrackStats(points)

  return NextResponse.json({
    date,
    employee: employee
      ? {
          nrp: employee.nrp,
          nama: employee.nama,
          jabatan: employee.jabatan || null,
          departemen: employee.departemen || null,
          site: employee.site || null,
        }
      : null,
    points: points.map((p) => ({
      latitude: p.latitude,
      longitude: p.longitude,
      accuracy_m: p.accuracy_m,
      recorded_at: p.recorded_at,
    })),
    stats,
  })
}
