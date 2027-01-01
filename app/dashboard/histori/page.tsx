'use client'

import { useMemo, useState } from 'react'
import PageHeader from '@/app/components/PageHeader'
import {
  CHANGE_HISTORY,
  CHANGE_CATEGORY_LABEL,
  CHANGE_STATUS_LABEL,
  type ChangeCategory,
  type ChangeStatus,
} from '@/app/lib/change-history'

const STATUS_STYLE: Record<ChangeStatus, string> = {
  live: 'bg-emerald-100 text-emerald-800',
  pr: 'bg-amber-100 text-amber-800',
  branch: 'bg-blue-100 text-blue-800',
  rencana: 'bg-slate-200 text-slate-700',
}

export default function HistoriPage() {
  const [query, setQuery] = useState('')
  const [kategori, setKategori] = useState<'semua' | ChangeCategory>('semua')
  const [status, setStatus] = useState<'semua' | ChangeStatus>('semua')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CHANGE_HISTORY.filter((e) => {
      if (kategori !== 'semua' && e.kategori !== kategori) return false
      if (status !== 'semua' && e.status !== status) return false
      if (!q) return true
      return `${e.judul} ${e.ringkasan} ${(e.fileTerkait || []).join(' ')} ${(e.commits || []).join(' ')}`
        .toLowerCase()
        .includes(q)
    })
  }, [query, kategori, status])

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 py-3 sm:py-4">
      <PageHeader
        title="Histori Perubahan"
        subtitle="Catatan perubahan aplikasi — entri tidak pernah dihapus, perbaikan dicatat sebagai entri baru"
        badge={`${CHANGE_HISTORY.length} CATATAN`}
      />

      <section className="bg-white border border-slate-200 rounded-[14px] p-4 shadow-sm mb-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul, file, atau commit…"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <select value={kategori} onChange={(e) => setKategori(e.target.value as typeof kategori)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold">
            <option value="semua">Semua kategori</option>
            {Object.entries(CHANGE_CATEGORY_LABEL).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold">
            <option value="semua">Semua status</option>
            {Object.entries(CHANGE_STATUS_LABEL).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>
      </section>

      <div className="space-y-3">
        {filtered.map((e) => (
          <article key={e.id} className="bg-white border border-slate-200 rounded-[14px] p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-slate-800">{e.judul}</h2>
                <div className="text-xs font-bold text-slate-500 mt-0.5">
                  {e.tanggal} · {CHANGE_CATEGORY_LABEL[e.kategori]}
                </div>
              </div>
              <span className={`px-2 py-1 rounded-full text-[10px] font-black ${STATUS_STYLE[e.status]}`}>
                {CHANGE_STATUS_LABEL[e.status]}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-2">{e.ringkasan}</p>
            {(e.commits?.length || e.fileTerkait?.length) ? (
              <details className="mt-3">
                <summary className="text-xs font-black text-[#003d79] cursor-pointer">Detail commit &amp; file terkait</summary>
                {e.commits?.length ? (
                  <div className="mt-2 text-xs text-slate-600">
                    <span className="font-bold">Commit:</span>{' '}
                    <span className="font-mono">{e.commits.join(', ')}</span>
                  </div>
                ) : null}
                {e.fileTerkait?.length ? (
                  <ul className="mt-1 text-xs font-mono text-slate-600 break-all space-y-0.5">
                    {e.fileTerkait.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : null}
              </details>
            ) : null}
            {e.rollback && <div className="mt-3 text-xs font-bold text-slate-500">Rollback: {e.rollback}</div>}
          </article>
        ))}
        {!filtered.length && (
          <div className="bg-white border border-slate-200 rounded-[14px] p-6 text-center text-sm font-bold text-slate-500">
            Tidak ada catatan yang cocok dengan filter.
          </div>
        )}
      </div>
    </div>
  )
}
