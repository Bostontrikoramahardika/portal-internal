import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/app/lib/auth'
import { supabaseAdmin } from '@/app/lib/supabase'

type RouteContext = {
  params: Promise<{ id: string; findingId: string }>
}

const VERIFY_ROLES = ['super_admin', 'hr_ho', 'hr_site', 'she_site', 'pjo_site']

export async function POST(req: NextRequest, { params }: RouteContext) {
  const auth = await requireAuth(req)
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status })
  const session = auth.session!
  const roles: string[] = session.roles || []

  if (!session.is_super_admin && !roles.some(role => VERIFY_ROLES.includes(role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 })
  }

  const { id, findingId } = await params
  const body = await req.json().catch(() => null)
  const status = body?.status
  const note = typeof body?.note === 'string' ? body.note.trim() : ''

  if (status !== 'SELESAI' && status !== 'DITOLAK') {
    return NextResponse.json({ error: 'Status verifikasi tidak valid' }, { status: 400 })
  }

  const { data: finding, error: findingError } = await supabaseAdmin
    .from('mcu_findings')
    .select('id, mcu_id, jenis_temuan, status_followup')
    .eq('id', findingId)
    .eq('mcu_id', id)
    .single()

  if (findingError || !finding) {
    return NextResponse.json({ error: 'Temuan tidak ditemukan' }, { status: 404 })
  }
  if (finding.status_followup !== 'SUDAH_FU') {
    return NextResponse.json({ error: 'Temuan belum memiliki tindak lanjut untuk diverifikasi' }, { status: 409 })
  }

  const now = new Date().toISOString()
  const { data: updated, error: updateError } = await supabaseAdmin
    .from('mcu_findings')
    .update({
      status_followup: status,
      verified_status: status,
      verified_by: session.nrp,
      verified_at: now,
      verified_note: note || null,
    })
    .eq('id', findingId)
    .eq('mcu_id', id)
    .select()
    .single()

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  const { error: auditError } = await supabaseAdmin.from('mcu_audit_log').insert({
    mcu_id: id,
    finding_id: findingId,
    action: status === 'SELESAI' ? 'VERIFY_FOLLOWUP_ACCEPTED' : 'VERIFY_FOLLOWUP_REJECTED',
    actor_nrp: session.nrp,
    actor_name: session.nama,
    actor_role: roles[0] || 'super_admin',
    before_data: finding,
    after_data: updated,
    note: note || `Verifikasi tindak lanjut: ${finding.jenis_temuan}`,
  })

  if (auditError) console.error('[MCU follow-up verification audit]', auditError.message)

  return NextResponse.json({ ok: true, data: updated })
}
