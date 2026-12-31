import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin } from '@/app/lib/auth'
import { buildDoctorStatus } from '@/app/lib/doctor-status'
import { CHANGE_HISTORY } from '@/app/lib/change-history'

export async function GET(req: NextRequest) {
  const gate = await requireSuperAdmin(req)
  if (!gate.ok) {
    return NextResponse.json({ ok: false, message: gate.message }, { status: gate.status })
  }

  const status = buildDoctorStatus({
    env: process.env as Record<string, string | undefined>,
    commitSha: process.env.VERCEL_GIT_COMMIT_SHA || null,
    nodeEnv: process.env.NODE_ENV || null,
  })

  return NextResponse.json({
    ok: true,
    ...status,
    historyTotal: CHANGE_HISTORY.length,
    historyLatest: CHANGE_HISTORY.slice(0, 3),
  })
}
