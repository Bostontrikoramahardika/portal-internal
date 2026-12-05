import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/app/lib/auth'
import { supabaseAdmin } from '@/app/lib/supabase'

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req)
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status })
  const session = auth.session!

  const { data: rosterRows, error: rosterError } = await supabaseAdmin
    .from('rosters')
    .select('tanggal')
    .eq('nrp', session.nrp)
    .eq('shift_code', 'CR')
    .order('tanggal', { ascending: true })

  if (rosterError) {
    return NextResponse.json({ error: rosterError.message }, { status: 500 })
  }

  const { data: leaveRows, error: leaveError } = await supabaseAdmin
    .from('leave_requests')
    .select('roster_cr_tanggal, status_final')
    .eq('nrp', session.nrp)
    .not('roster_cr_tanggal', 'is', null)

  if (leaveError) {
    return NextResponse.json({ error: leaveError.message }, { status: 500 })
  }

  const claimedDates = new Set(
    (leaveRows || [])
      .filter((row: any) => row.status_final !== 'DITOLAK')
      .map((row: any) => String(row.roster_cr_tanggal))
  )

  const crDates = Array.from(new Set((rosterRows || []).map((row: any) => String(row.tanggal))))
    .filter(Boolean)
    .map(tanggal => ({ tanggal, sudah_diklaim: claimedDates.has(tanggal) }))

  return NextResponse.json({ cr_dates: crDates })
}
