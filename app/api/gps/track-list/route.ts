// app/api/gps/track-list/route.ts
// Daftar karyawan yang punya GPS Track pada tanggal tertentu, lengkap dengan
// jumlah titik dan jarak tempuh. Khusus HR & Super Admin.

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

  const date = request.nextUrl.searchParams.get('date') || ''
  const site = request.nextUrl.searchParams.get('site') || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: 'Parameter date=YYYY-MM-DD wajib diisi' },
      { status: 400 },
    )
  }

  let points: any[]
  try {
    points = await ambilSemua(
      supabaseAdmin,
      'gps_track_points',
      'nrp,latitude,longitude,accuracy_m,recorded_at,tanggal',
      (q) => q.eq('tanggal', date),
      ['recorded_at'],
    )
  } catch (e: any) {
    console.error('[gps/track-list]', e?.message)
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

  if (!points.length) return NextResponse.json({ date, rows: [] })

  const nrps = [...new Set(points.map((p) => String(p.nrp)))]
  let employees: any[] = []
  try {
    employees = await ambilSemua(
      supabaseAdmin,
      'employees',
      'nrp,nama,jabatan,departemen,site',
      (q) => q.in('nrp', nrps),
      ['nama'],
    )
  } catch {
    employees = []
  }
  const empByNrp = new Map<string, any>()
  for (const e of employees) {
    empByNrp.set(String(e.nrp), e)
    empByNrp.set(String(e.nrp).replace(/^0+/, ''), e)
  }

  const grouped = new Map<string, any[]>()
  for (const p of points) {
    const k = String(p.nrp)
    if (!grouped.has(k)) grouped.set(k, [])
    grouped.get(k)!.push(p)
  }

  let rows = [...grouped.entries()].map(([nrp, pts]) => {
    const emp = empByNrp.get(nrp) || empByNrp.get(nrp.replace(/^0+/, ''))
    const stats = computeTrackStats(pts)
    return {
      nrp,
      nama: emp?.nama || nrp,
      jabatan: emp?.jabatan || null,
      departemen: emp?.departemen || null,
      site: emp?.site || null,
      pointCount: stats.pointCount,
      totalDistanceM: stats.totalDistanceM,
      firstAt: stats.firstAt,
      lastAt: stats.lastAt,
    }
  })
  if (site) rows = rows.filter((r) => r.site === site)
  rows.sort((a, b) => a.nama.localeCompare(b.nama))

  return NextResponse.json({ date, rows })
}
