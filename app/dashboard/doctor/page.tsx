'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import PageHeader from '@/app/components/PageHeader'

interface DoctorStatus {
  ok: boolean
  message?: string
  commitSha?: string | null
  nodeEnv?: string
  repairMode?: 'dev-write' | 'read-only'
  env?: Record<string, boolean>
  envMissing?: string[]
  inventory?: {
    totalRoutes: number
    totalPages: number
    protectedDetected: number
    serviceRoleRoutes: number
    legacyReviewCount: number
    legacyReviewRoutes: string[]
    dashboardPages: number
    pagesWithPageHeader: number
    pagesWithoutPageHeader: number
    baseline: {
      emojiOccurrences: number
      emojiFiles: number
      arbitraryHexClasses: number
      arbitraryHexUnique: number
      pagesWithoutPageHeader: number
      strayRootFiles: string[]
    }
    themeTokens: Record<string, string | null>
  }
  historyTotal?: number
  historyLatest?: Array<{ id: string; tanggal: string; judul: string; kategori: string; status: string }>
}

function authHeaders(): Record<string, string> {
  try {
    const token = localStorage.getItem('btm_session_token_v1')
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}

function Badge({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
        ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
      }`}
    >
      {children}
    </span>
  )
}

export default function DoctorPage() {
  const [status, setStatus] = useState<DoctorStatus | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [repairBusy, setRepairBusy] = useState(false)
  const [repairMsg, setRepairMsg] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/doctor/status', {
        credentials: 'include',
        headers: authHeaders(),
        cache: 'no-store',
      })
      const data = (await res.json()) as DoctorStatus
      if (!res.ok || !data.ok) {
        setError(data.message || `Gagal memuat Doctor (HTTP ${res.status}). Halaman ini khusus Super Admin.`)
        setStatus(null)
      } else {
        setStatus(data)
      }
    } catch {
      setError('Tidak bisa menghubungi server Doctor. Periksa koneksi lalu coba lagi.')
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function runRepair() {
    if (!window.confirm('Pindahkan file skrip/patch nyasar BARU di root repo ke folder karantina lokal (.quarantine)? File baseline yang sudah dikenal tidak disentuh.')) return
    setRepairBusy(true)
    setRepairMsg('')
    try {
      const res = await fetch('/api/doctor/repair', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ action: 'quarantine-stray-root-files' }),
      })
      const data = await res.json()
      setRepairMsg(data.message || (res.ok ? 'Perbaikan selesai.' : 'Perbaikan gagal.'))
      if (res.ok) await load()
    } catch {
      setRepairMsg('Perbaikan gagal dijalankan. Lihat terminal dev untuk detailnya.')
    } finally {
      setRepairBusy(false)
    }
  }

  function downloadReport() {
    if (!status) return
    const blob = new Blob([JSON.stringify(status, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'doctor-report.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const inv = status?.inventory
  const canRepair = status?.repairMode === 'dev-write'

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 py-3 sm:py-4">
      <PageHeader
        title="Doctor Aplikasi"
        subtitle="Diagnosa kontrol, keamanan, env, dan anti-penyimpangan desain"
        badge={status ? (status.repairMode === 'dev-write' ? 'MODE LOKAL' : 'READ-ONLY') : undefined}
        rightAction={
          <div className="flex gap-2">
            <button type="button" onClick={() => void load()} className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold">
              Muat ulang
            </button>
            <button
              type="button"
              onClick={downloadReport}
              disabled={!status}
              className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-900 text-xs font-bold disabled:opacity-50"
            >
              Unduh laporan
            </button>
          </div>
        }
      />

      {loading && <div className="bg-white border border-slate-200 rounded-[14px] p-4 text-sm text-slate-600">Memeriksa aplikasi…</div>}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-[14px] p-4 text-sm font-bold">{error}</div>
      )}

      {status && inv && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-[14px] p-4 shadow-sm">
            <h2 className="text-sm sm:text-base font-black text-slate-800">Ringkasan pemeriksaan</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-center">
              {[
                ['Route terdaftar', inv.totalRoutes],
                ['Route dengan auth terdeteksi', inv.protectedDetected],
                ['Route perlu klasifikasi (legacy-review)', inv.legacyReviewCount],
                ['Halaman tanpa PageHeader', inv.pagesWithoutPageHeader],
              ].map(([label, value]) => (
                <div key={String(label)} className="bg-slate-50 border border-slate-200 rounded-[10px] p-3">
                  <div className="text-xl font-black text-[#003d79]">{value}</div>
                  <div className="text-[11px] font-bold text-slate-500 mt-1">{label}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Commit terdeploy: <span className="font-mono font-bold">{status.commitSha ? status.commitSha.slice(0, 7) : 'tidak tersedia dari environment'}</span>
              {' · '}Mode perbaikan: <span className="font-bold">{canRepair ? 'lokal/dev (tulis terbatas)' : 'production read-only'}</span>
              {' · '}Histori tercatat: <Link href="/dashboard/histori" className="font-bold text-[#003d79] underline">lihat halaman Histori</Link>
            </p>
          </section>

          <section className="bg-white border border-slate-200 rounded-[14px] p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-sm sm:text-base font-black text-slate-800">Variabel environment wajib</h2>
              <Badge ok={(status.envMissing || []).length === 0}>
                {(status.envMissing || []).length === 0 ? 'LENGKAP' : `${status.envMissing?.length} BELUM TERISI`}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">Hanya status ada/tidak yang ditampilkan. Nilai env tidak pernah dikirim ke browser.</p>
            <div className="mt-3 divide-y divide-slate-100">
              {Object.entries(status.env || {}).map(([name, present]) => (
                <div key={name} className="py-2 flex items-center justify-between gap-3">
                  <span className="font-mono text-xs sm:text-sm font-bold text-slate-700">{name}</span>
                  <Badge ok={Boolean(present)}>{present ? 'TERISI' : 'KOSONG'}</Badge>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-[14px] p-4 shadow-sm">
            <h2 className="text-sm sm:text-base font-black text-slate-800">Batas anti-penyimpangan (baseline)</h2>
            <div className="grid sm:grid-cols-2 gap-3 mt-3 text-sm">
              <div className="bg-slate-50 border border-slate-200 rounded-[10px] p-3">
                <div className="font-bold text-slate-700">Emoji di file .tsx</div>
                <div className="mt-1 text-slate-600">{inv.baseline.emojiOccurrences} kemunculan pada {inv.baseline.emojiFiles} file — tidak boleh bertambah.</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-[10px] p-3">
                <div className="font-bold text-slate-700">Kelas warna hex arbitrer</div>
                <div className="mt-1 text-slate-600">{inv.baseline.arbitraryHexClasses} kelas, {inv.baseline.arbitraryHexUnique} warna unik — tidak boleh bertambah.</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-[10px] p-3">
                <div className="font-bold text-slate-700">Token tema terkunci</div>
                <div className="mt-1 font-mono text-xs text-slate-600">
                  pama-blue {inv.themeTokens.pamaBlue || '-'} · pama-yellow {inv.themeTokens.pamaYellow || '-'} · navy {inv.themeTokens.btmNavy || '-'} · bg {inv.themeTokens.btmBg || '-'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-[10px] p-3">
                <div className="font-bold text-slate-700">File skrip root yang sudah dikenal</div>
                <div className="mt-1 text-slate-600">{inv.baseline.strayRootFiles.length} file dibekukan di baseline. File skrip/patch BARU di root akan ditolak gate kontrol.</div>
              </div>
            </div>
            {inv.legacyReviewRoutes.length > 0 && (
              <details className="mt-3 bg-amber-50 border border-amber-200 rounded-[10px] p-3">
                <summary className="text-sm font-bold text-amber-900 cursor-pointer">
                  {inv.legacyReviewCount} route legacy-review — wajib diklasifikasi manual pada Fase A
                </summary>
                <ul className="mt-2 text-xs font-mono text-amber-900 space-y-1 break-all">
                  {inv.legacyReviewRoutes.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-[14px] p-4 shadow-sm">
            <h2 className="text-sm sm:text-base font-black text-slate-800">Perbaikan aman</h2>
            <p className="text-sm text-slate-600 mt-1">
              Perbaikan tulis hanya berjalan di mode lokal/dev: file skrip/patch nyasar baru di root repo dipindah ke folder
              <span className="font-mono font-bold"> .quarantine/</span> untuk ditinjau. Di production halaman ini read-only —
              perbaikan dilakukan lewat branch, PR, CI, lalu merge. Halaman web tidak pernah menulis file production.
            </p>
            <button
              type="button"
              disabled={!canRepair || repairBusy}
              onClick={() => void runRepair()}
              className="mt-3 px-4 py-2 rounded-lg bg-[#003d79] text-white text-sm font-bold disabled:opacity-40"
            >
              {repairBusy ? 'Memproses…' : 'Karantina file nyasar (lokal saja)'}
            </button>
            {!canRepair && <span className="ml-3 text-xs font-bold text-slate-500">Nonaktif di mode production.</span>}
            {repairMsg && <div className="mt-3 text-sm font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-[10px] p-3">{repairMsg}</div>}
          </section>
        </div>
      )}
    </div>
  )
}
