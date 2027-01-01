'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import PageHeader from '@/app/components/PageHeader'
import { getWitaToday } from '@/app/lib/timezone'
import { calculateDistance } from '@/app/lib/gps-distance'

interface TrackRow {
  nrp: string
  nama: string
  jabatan: string | null
  departemen: string | null
  site: string | null
  pointCount: number
  totalDistanceM: number
  firstAt: string | null
  lastAt: string | null
}

interface TrackPoint {
  latitude: number
  longitude: number
  accuracy_m: number | null
  recorded_at: string
}

interface TrackDetail {
  date: string
  employee: {
    nrp: string
    nama: string
    jabatan: string | null
    departemen: string | null
    site: string | null
  } | null
  points: TrackPoint[]
  stats: {
    totalDistanceM: number
    pointCount: number
    firstAt: string | null
    lastAt: string | null
    durationSec: number
  }
}

function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`
  return `${(m / 1000).toFixed(2).replace('.', ',')} km`
}

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} dtk`
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  return h > 0 ? `${h} j ${m} mnt` : `${m} mnt`
}

// Peta jejak sederhana (SVG, tanpa library eksternal): proyeksi lat/lng
// dinormalisasi ke kotak 800x500 dengan koreksi cos(latitude) untuk lng.
function TrackSvg({ points }: { points: TrackPoint[] }) {
  const projected = useMemo(() => {
    if (!points.length) return []
    const lats = points.map((p) => p.latitude)
    const lngs = points.map((p) => p.longitude)
    const minLat = Math.min(...lats)
    const maxLat = Math.max(...lats)
    const minLng = Math.min(...lngs)
    const maxLng = Math.max(...lngs)
    const kx = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
    const spanX = Math.max((maxLng - minLng) * kx, 0.001)
    const spanY = Math.max(maxLat - minLat, 0.001)
    const s = Math.min(800 / (spanX * 1.18), 500 / (spanY * 1.18))
    return points.map((p) => ({
      x: 400 + (((p.longitude - minLng) * kx - spanX / 2) * s),
      y: 250 + ((maxLat - p.latitude - spanY / 2) * s),
    }))
  }, [points])

  if (!points.length) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
        Belum ada titik GPS pada tanggal ini.
      </div>
    )
  }

  const first = projected[0]
  const last = projected[projected.length - 1]

  return (
    <svg
      viewBox="0 0 800 500"
      preserveAspectRatio="xMidYMid meet"
      className="h-auto w-full rounded-xl border border-slate-200 bg-slate-50"
    >
      <text x={772} y={26} textAnchor="end" fontSize={13} fontWeight={700} className="fill-slate-500">
        UTARA
      </text>
      <polygon points="776,34 784,52 768,52" className="fill-slate-400" />
      {projected.length > 1 && (
        <polyline
          points={projected.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          fill="none"
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-blue-700"
        />
      )}
      {projected.slice(1, -1).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={4} strokeWidth={1.5} className="fill-blue-600 stroke-white" />
      ))}
      <circle cx={first.x} cy={first.y} r={9} strokeWidth={2} className="fill-emerald-600 stroke-white" />
      <text x={first.x + 14} y={first.y + 4} fontSize={13} fontWeight={700} className="fill-emerald-700">
        AWAL
      </text>
      {projected.length > 1 && (
        <>
          <circle cx={last.x} cy={last.y} r={9} strokeWidth={2} className="fill-red-600 stroke-white" />
          <text x={last.x + 14} y={last.y + 4} fontSize={13} fontWeight={700} className="fill-red-700">
            AKHIR
          </text>
        </>
      )}
    </svg>
  )
}

export default function GpsTrackPage() {
  const [dateStr, setDateStr] = useState(getWitaToday())
  const [siteFilter, setSiteFilter] = useState('')
  const [rows, setRows] = useState<TrackRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedNrp, setSelectedNrp] = useState('')
  const [detail, setDetail] = useState<TrackDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadList = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/gps/track-list?date=${dateStr}`, {
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 403) {
        setError(
          'Akses khusus HR & Super Admin. Akun Anda tidak memiliki izin membuka GPS Track.',
        )
        setRows([])
        return
      }
      if (!res.ok) {
        setError(data?.error || 'Gagal memuat daftar GPS Track')
        setRows([])
        return
      }
      setRows(Array.isArray(data.rows) ? data.rows : [])
    } catch {
      setError('Gagal terhubung ke server')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [dateStr])

  useEffect(() => {
    loadList()
  }, [loadList])

  const loadDetail = useCallback(
    async (nrp: string) => {
      setSelectedNrp(nrp)
      setDetail(null)
      setDetailLoading(true)
      try {
        const res = await fetch(
          `/api/gps/track-detail?nrp=${encodeURIComponent(nrp)}&date=${dateStr}`,
          { credentials: 'same-origin' },
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setError(data?.error || 'Gagal memuat detail track')
          return
        }
        setDetail(data)
      } catch {
        setError('Gagal terhubung ke server')
      } finally {
        setDetailLoading(false)
      }
    },
    [dateStr],
  )

  const sites = useMemo(
    () =>
      [
        ...new Set(rows.map((r) => r.site).filter(Boolean) as string[]),
      ].sort(),
    [rows],
  )
  const shownRows = siteFilter
    ? rows.filter((r) => r.site === siteFilter)
    : rows

  const pointRows = useMemo(() => {
    if (!detail) return []
    return detail.points.map((p, i) => ({
      p,
      seg:
        i === 0
          ? 0
          : calculateDistance(
              detail.points[i - 1].latitude,
              detail.points[i - 1].longitude,
              p.latitude,
              p.longitude,
            ),
    }))
  }, [detail])

  const statCards = detail
    ? [
        { label: 'Jarak Total', value: formatDistance(detail.stats.totalDistanceM) },
        { label: 'Jumlah Titik', value: String(detail.stats.pointCount) },
        { label: 'Mulai', value: formatTime(detail.stats.firstAt) },
        { label: 'Selesai', value: formatTime(detail.stats.lastAt) },
        { label: 'Durasi Track', value: formatDuration(detail.stats.durationSec) },
      ]
    : []

  return (
    <div className="space-y-4">
      <PageHeader
        title="GPS Track Karyawan"
        subtitle="Jejak pergerakan selama jam shift — khusus HR & Super Admin"
        showBack={false}
      />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="text-sm text-slate-600">
          Tanggal
          <input
            type="date"
            value={dateStr}
            onChange={(e) => {
              setDateStr(e.target.value)
              setSelectedNrp('')
              setDetail(null)
            }}
            className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
          />
        </label>
        <label className="text-sm text-slate-600">
          Site
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
          >
            <option value="">Semua Site</option>
            {sites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={loadList}
          className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-bold text-white hover:bg-blue-900"
        >
          Muat Ulang
        </button>
        <p className="max-w-md text-xs text-slate-500">
          Titik direkam otomatis selama jam shift sesuai roster, saat
          aplikasi terbuka di HP karyawan. Data tersimpan 30 hari.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-800">
          Karyawan dengan track pada {dateStr}{' '}
          <span className="font-normal text-slate-500">
            ({shownRows.length} orang)
          </span>
        </div>
        {loading ? (
          <p className="p-4 text-sm text-slate-500">Memuat...</p>
        ) : shownRows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">
            Tidak ada titik GPS pada tanggal ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="px-4 py-2 font-semibold">Karyawan</th>
                  <th className="px-4 py-2 font-semibold">Jabatan</th>
                  <th className="px-4 py-2 font-semibold">Site</th>
                  <th className="px-4 py-2 font-semibold">Titik</th>
                  <th className="px-4 py-2 font-semibold">Jarak</th>
                  <th className="px-4 py-2 font-semibold">Waktu Track</th>
                  <th className="px-4 py-2 font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {shownRows.map((r) => (
                  <tr
                    key={r.nrp}
                    className={`border-b border-slate-100 ${
                      selectedNrp === r.nrp ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-800">{r.nama}</div>
                      <div className="text-xs text-slate-500">NRP {r.nrp}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {r.jabatan || '-'}
                      <br />
                      <span className="text-xs text-slate-400">
                        {r.departemen || ''}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.site || '-'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.pointCount}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {formatDistance(r.totalDistanceM)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {formatTime(r.firstAt)} - {formatTime(r.lastAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => loadDetail(r.nrp)}
                        className="font-bold text-blue-800 hover:underline"
                      >
                        Lihat Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(detailLoading || detail) && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            {detailLoading ? (
              <p className="text-sm text-slate-500">Memuat detail track...</p>
            ) : (
              <div className="text-sm">
                <span className="font-black text-slate-800">
                  {detail?.employee?.nama || selectedNrp}
                </span>{' '}
                <span className="text-slate-500">
                  NRP {detail?.employee?.nrp || selectedNrp}
                  {detail?.employee?.jabatan
                    ? ` — ${detail.employee.jabatan}`
                    : ''}
                  {detail?.employee?.site ? ` — ${detail.employee.site}` : ''}
                </span>
              </div>
            )}
          </div>

          {detail && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {statCards.map((c) => (
                  <div
                    key={c.label}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      {c.label}
                    </div>
                    <div className="mt-1 text-base font-black text-slate-800">
                      {c.value}
                    </div>
                  </div>
                ))}
              </div>

              <TrackSvg points={detail.points} />

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="px-4 py-2 font-semibold">Waktu</th>
                      <th className="px-4 py-2 font-semibold">Koordinat</th>
                      <th className="px-4 py-2 font-semibold">Akurasi</th>
                      <th className="px-4 py-2 font-semibold">
                        Jarak dari titik sebelumnya
                      </th>
                      <th className="px-4 py-2 font-semibold">Peta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pointRows.map(({ p, seg }, i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="px-4 py-2 text-slate-700">
                          {formatTime(p.recorded_at)}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs text-slate-600">
                          {p.latitude.toFixed(6)}, {p.longitude.toFixed(6)}
                        </td>
                        <td className="px-4 py-2 text-slate-600">
                          {p.accuracy_m
                            ? `±${Math.round(p.accuracy_m)} m`
                            : '-'}
                        </td>
                        <td className="px-4 py-2 text-slate-600">
                          {i === 0 ? '-' : formatDistance(seg)}
                        </td>
                        <td className="px-4 py-2">
                          <a
                            href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-blue-800 hover:underline"
                          >
                            Buka Maps
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
