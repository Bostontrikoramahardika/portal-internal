// app/api/gps/track/route.ts
// Penerima titik GPS Track dari HP karyawan (batch dari antrean IndexedDB).
// - NRP selalu diambil dari session; client tidak bisa mengirim atas nama
//   orang lain.
// - Server hanya menyimpan titik yang berada di dalam jendela shift roster
//   karyawan itu (SIANG 05:00-16:59 / MALAM 17:00-04:59 waktu site).
// - Titik duplikat (hasil retry sync yang tidak pasti) dilewati.

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/lib/auth'
import { supabaseAdmin } from '@/app/lib/supabase-admin'
import { getSiteDate, DEFAULT_TIMEZONE, type Timezone } from '@/app/lib/timezone'
import { sanitizeAccuracy } from '@/app/lib/gps-distance'
import {
  GPS_TRACK_TIMEZONE,
  addDaysToDateStr,
  isWithinShiftWindow,
} from '@/app/lib/gps-track-core'

const MAX_POINTS_PER_REQUEST = 200
const MAX_POINT_AGE_MS = 36 * 60 * 60 * 1000

async function resolveSiteTimezone(
  siteName: string | null | undefined,
): Promise<string> {
  if (!siteName) return GPS_TRACK_TIMEZONE
  try {
    const { data } = await supabaseAdmin
      .from('sites_config')
      .select('timezone')
      .eq('nama_site', siteName)
      .eq('active', true)
      .maybeSingle()
    return (data?.timezone as Timezone) || DEFAULT_TIMEZONE
  } catch {
    return GPS_TRACK_TIMEZONE
  }
}

function nrpVariants(nrp: string): string[] {
  const base = String(nrp).trim()
  const alt = base.startsWith('0') ? base.slice(1) : '0' + base
  return alt ? [base, alt] : [base]
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get('session_token')?.value
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const session = await getSession(token)
  if (!session) return NextResponse.json({ error: 'Session expired' }, { status: 401 })

  let points: any[]
  try {
    const body = await request.json()
    points = Array.isArray(body?.points) ? body.points : []
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid' }, { status: 400 })
  }
  if (points.length === 0 || points.length > MAX_POINTS_PER_REQUEST) {
    return NextResponse.json(
      { error: `Jumlah titik harus 1-${MAX_POINTS_PER_REQUEST} per kiriman` },
      { status: 400 },
    )
  }

  const nowMs = Date.now()
  const tz = await resolveSiteTimezone(session.site)

  interface ValidPoint {
    latitude: number
    longitude: number
    accuracy: number
    recordedAt: Date
    recordedIso: string
    tanggal: string
  }
  const valid: ValidPoint[] = []
  let rejectedInvalid = 0
  for (const p of points) {
    const lat = Number(p?.latitude)
    const lng = Number(p?.longitude)
    const at = new Date(p?.recorded_at)
    if (
      !Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lng) || lng < -180 || lng > 180 ||
      Number.isNaN(+at) ||
      +at < nowMs - MAX_POINT_AGE_MS ||
      +at > nowMs + 10 * 60 * 1000
    ) {
      rejectedInvalid++
      continue
    }
    valid.push({
      latitude: lat,
      longitude: lng,
      accuracy: sanitizeAccuracy(p?.accuracy),
      recordedAt: at,
      recordedIso: at.toISOString(),
      tanggal: getSiteDate(at, tz as Timezone),
    })
  }

  if (valid.length === 0) {
    return NextResponse.json({
      received: points.length,
      inserted: 0,
      rejectedInvalid,
      rejectedOutOfShift: 0,
      rejectedDuplicate: 0,
    })
  }

  // Roster di sekitar tanggal titik (perlu hari sebelumnya untuk
  // tumpahan shift MALAM yang melewati tengah malam).
  const dateSet = new Set<string>()
  for (const v of valid) {
    dateSet.add(addDaysToDateStr(v.tanggal, -1))
    dateSet.add(v.tanggal)
  }
  const { data: rosters, error: rosterErr } = await supabaseAdmin
    .from('rosters')
    .select('nrp, tanggal, shift_code')
    .in('nrp', nrpVariants(session.nrp))
    .in('tanggal', [...dateSet])
  if (rosterErr) {
    console.error('[gps/track] roster error:', rosterErr.message)
    return NextResponse.json({ error: 'Gagal memeriksa roster' }, { status: 500 })
  }
  const rosterByDate: Record<string, string> = {}
  for (const r of rosters || []) {
    const t = String(r.tanggal).slice(0, 10)
    if (t && !(t in rosterByDate)) rosterByDate[t] = String(r.shift_code || '')
  }

  // Lewati titik yang sudah tersimpan (retry sync yang hasilnya tidak pasti).
  const { data: existing } = await supabaseAdmin
    .from('gps_track_points')
    .select('recorded_at')
    .eq('nrp', session.nrp)
    .in('recorded_at', valid.map((v) => v.recordedIso))
  const existingMs = new Set(
    (existing || []).map((e: any) => +new Date(e.recorded_at)),
  )

  const rows: any[] = []
  let rejectedOutOfShift = 0
  let rejectedDuplicate = 0
  for (const v of valid) {
    if (existingMs.has(+v.recordedAt)) {
      rejectedDuplicate++
      continue
    }
    if (!isWithinShiftWindow(v.recordedAt, rosterByDate, tz)) {
      rejectedOutOfShift++
      continue
    }
    rows.push({
      nrp: session.nrp,
      latitude: v.latitude,
      longitude: v.longitude,
      accuracy_m: v.accuracy > 0 ? v.accuracy : null,
      recorded_at: v.recordedIso,
      tanggal: v.tanggal,
    })
  }

  if (rows.length > 0) {
    const { error: insertErr } = await supabaseAdmin
      .from('gps_track_points')
      .insert(rows)
    if (insertErr) {
      console.error('[gps/track] insert error:', insertErr.message)
      if (insertErr.message.includes('gps_track_points')) {
        return NextResponse.json(
          {
            error:
              'Tabel gps_track_points belum dibuat. Jalankan SQL GPS Track di Supabase.',
          },
          { status: 503 },
        )
      }
      return NextResponse.json({ error: 'Gagal menyimpan titik GPS' }, { status: 500 })
    }
  }

  return NextResponse.json({
    received: points.length,
    inserted: rows.length,
    rejectedInvalid,
    rejectedOutOfShift,
    rejectedDuplicate,
  })
}
