// app/api/cron/gps-cleanup/route.ts
// Pembersihan GPS Track yang sudah lewat masa retensi (30 hari).
// Dipanggil GitHub Actions harian memakai header x-cron-secret
// (nilai sama dengan env CRON_SECRET aplikasi) — pola sama dengan
// /api/cron/reminder-h1.

import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/app/lib/supabase-admin'

const RETENTION_DAYS = 30

export async function GET(req: NextRequest) {
  const secret =
    req.headers.get('x-cron-secret') || req.nextUrl.searchParams.get('secret')

  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const cutoff = new Date(
    Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString()

  const { data, error } = await supabaseAdmin
    .from('gps_track_points')
    .delete()
    .lt('recorded_at', cutoff)
    .select('id')

  if (error) {
    console.error('[gps-cleanup]', error.message)
    if (error.message.includes('gps_track_points')) {
      return NextResponse.json(
        {
          error:
            'Tabel gps_track_points belum dibuat. Jalankan SQL GPS Track di Supabase.',
        },
        { status: 503 },
      )
    }
    return NextResponse.json({ error: 'Cleanup GPS Track gagal' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    deleted: data?.length ?? 0,
    cutoff,
    retentionDays: RETENTION_DAYS,
  })
}
