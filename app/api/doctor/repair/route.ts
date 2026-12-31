import { NextRequest, NextResponse } from 'next/server'
import { mkdir, readdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { requireSuperAdmin } from '@/app/lib/auth'
import { ACCESS_INVENTORY } from '@/app/lib/doctor-status'

// Perbaikan otomatis Doctor: sengaja SANGAT sempit.
// - Hanya Super Admin.
// - Hanya mode lokal/dev. Di production endpoint ini read-only (403):
//   perbaikan kode/file produksi wajib lewat branch + PR, tidak pernah
//   tulis filesystem langsung dari halaman web.
// - Satu-satunya aksi: KARANTINA file skrip/patch nyasar BARU di root repo
//   (tidak ada di baseline inventaris) ke folder .quarantine/ lokal.
//   Client tidak boleh mengirim nama path apa pun.

const ACTION = 'quarantine-stray-root-files'
const STRAY_RE = /\.(js|cjs|mjs|ps1|patch|txt|html)$/i
const CONFIG_ALLOWLIST = new Set(['eslint.config.mjs', 'postcss.config.mjs'])

export async function POST(req: NextRequest) {
  const gate = await requireSuperAdmin(req)
  if (!gate.ok) {
    return NextResponse.json({ ok: false, message: gate.message }, { status: gate.status })
  }

  let action: unknown
  try {
    const body = await req.json()
    action = body?.action
  } catch {
    return NextResponse.json({ ok: false, message: 'Body JSON tidak valid.' }, { status: 400 })
  }
  if (action !== ACTION) {
    return NextResponse.json(
      { ok: false, message: `Aksi tidak diizinkan. Hanya: ${ACTION}` },
      { status: 400 }
    )
  }

  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      {
        ok: false,
        message:
          'Mode production bersifat read-only. Unduh laporan Doctor, perbaiki lewat branch/PR, lalu merge. Karantina file hanya berjalan di mode lokal (npm run dev).',
      },
      { status: 403 }
    )
  }

  try {
    const root = process.cwd()
    const known = new Set(ACCESS_INVENTORY.baseline.strayRootFiles || [])
    const entries = await readdir(root, { withFileTypes: true })
    const strays = entries
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .filter(
        (n) =>
          STRAY_RE.test(n) &&
          !CONFIG_ALLOWLIST.has(n) &&
          !n.includes('.config.') &&
          !known.has(n)
      )
      .sort()

    if (!strays.length) {
      return NextResponse.json({
        ok: true,
        moved: [],
        message: 'Tidak ditemukan file skrip/patch nyasar baru di root.',
      })
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const quarantineDir = join(root, '.quarantine', `manual-${stamp}`)
    await mkdir(quarantineDir, { recursive: true })
    for (const name of strays) {
      await rename(join(root, name), join(quarantineDir, name))
    }
    return NextResponse.json({
      ok: true,
      moved: strays,
      quarantineDir: `.quarantine/manual-${stamp}`,
      message: `${strays.length} file dipindah ke karantina lokal. Tinjau isinya sebelum menghapus permanen.`,
    })
  } catch (err) {
    console.error('[doctor/repair] gagal karantina file nyasar:', err)
    return NextResponse.json(
      { ok: false, message: 'Perbaikan gagal dijalankan di server lokal. Lihat log terminal dev.' },
      { status: 500 }
    )
  }
}
