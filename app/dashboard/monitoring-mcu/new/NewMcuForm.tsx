'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, Save } from 'lucide-react'

type FormState = {
  nrp: string
  tanggal_mcu: string
  jenis_mcu: string
  hasil: string
  dokter: string
  rumah_sakit: string
  tanggal_berlaku: string
  tanggal_expired: string
  butuh_followup: boolean
  temuan_summary: string
  catatan_hrga: string
}

const initialForm: FormState = {
  nrp: '',
  tanggal_mcu: '',
  jenis_mcu: 'MCU Periodik',
  hasil: 'FIT',
  dokter: '',
  rumah_sakit: '',
  tanggal_berlaku: '',
  tanggal_expired: '',
  butuh_followup: false,
  temuan_summary: '',
  catatan_hrga: '',
}

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
const labelClass = 'mb-1.5 block text-xs font-bold text-slate-600'

export default function NewMcuForm({ initialNrp = '' }: { initialNrp?: string }) {
  const router = useRouter()
  const [form, setForm] = useState<FormState>(() => ({ ...initialForm, nrp: initialNrp.trim() }))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const nrp = form.nrp.trim()
    if (!nrp) {
      setError('NRP karyawan wajib diisi.')
      return
    }
    if (!form.tanggal_mcu) {
      setError('Tanggal MCU wajib diisi.')
      return
    }

    setSubmitting(true)
    try {
      const token = localStorage.getItem('btm_session_token_v1')
      const response = await fetch('/api/mcu/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...form,
          nrp,
          dokter: form.dokter.trim() || null,
          rumah_sakit: form.rumah_sakit.trim() || null,
          tanggal_berlaku: form.tanggal_berlaku || null,
          tanggal_expired: form.tanggal_expired || null,
          temuan_summary: form.temuan_summary.trim() || null,
          catatan_hrga: form.catatan_hrga.trim() || null,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok || !result.ok || !result.data?.id) {
        throw new Error(result.error || `Gagal menyimpan data (HTTP ${response.status}).`)
      }
      router.replace(`/dashboard/monitoring-mcu/${encodeURIComponent(result.data.id)}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Terjadi kesalahan saat menyimpan data.')
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7fa] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => router.push('/dashboard/monitoring-mcu')}
          className="mb-4 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-[#003d79] hover:bg-blue-50"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke Monitoring MCU
        </button>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="bg-[#003d79] px-5 py-6 text-white sm:px-7">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-100">Monitoring MCU</p>
            <h1 className="mt-1 text-xl font-black sm:text-2xl">Input MCU Baru</h1>
            <p className="mt-2 text-sm text-blue-100">Isi data pemeriksaan. Pastikan NRP dan tanggal sudah benar sebelum menyimpan.</p>
          </header>

          <form onSubmit={submit} className="space-y-5 p-5 sm:p-7">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="nrp">NRP karyawan <span className="text-rose-600">*</span></label>
                <input id="nrp" className={inputClass} value={form.nrp} onChange={e => update('nrp', e.target.value)} required autoComplete="off" />
              </div>
              <div>
                <label className={labelClass} htmlFor="tanggal_mcu">Tanggal MCU <span className="text-rose-600">*</span></label>
                <input id="tanggal_mcu" type="date" className={inputClass} value={form.tanggal_mcu} onChange={e => update('tanggal_mcu', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass} htmlFor="jenis_mcu">Jenis MCU</label>
                <input id="jenis_mcu" className={inputClass} value={form.jenis_mcu} onChange={e => update('jenis_mcu', e.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor="hasil">Hasil</label>
                <select id="hasil" className={inputClass} value={form.hasil} onChange={e => update('hasil', e.target.value)}>
                  <option value="FIT">FIT</option>
                  <option value="FIT_WITH_NOTE">FIT WITH NOTE</option>
                  <option value="UNFIT">UNFIT</option>
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="dokter">Dokter</label>
                <input id="dokter" className={inputClass} value={form.dokter} onChange={e => update('dokter', e.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor="rumah_sakit">Rumah sakit / klinik</label>
                <input id="rumah_sakit" className={inputClass} value={form.rumah_sakit} onChange={e => update('rumah_sakit', e.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor="tanggal_berlaku">Tanggal berlaku</label>
                <input id="tanggal_berlaku" type="date" className={inputClass} value={form.tanggal_berlaku} onChange={e => update('tanggal_berlaku', e.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor="tanggal_expired">Tanggal kedaluwarsa</label>
                <input id="tanggal_expired" type="date" className={inputClass} value={form.tanggal_expired} onChange={e => update('tanggal_expired', e.target.value)} />
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-amber-600" checked={form.butuh_followup} onChange={e => update('butuh_followup', e.target.checked)} />
              <span><strong>Perlu tindak lanjut</strong><span className="mt-0.5 block text-xs text-amber-800">Jika dipilih, sistem menghitung batas tindak lanjut 30 hari dari tanggal MCU.</span></span>
            </label>

            <div>
              <label className={labelClass} htmlFor="temuan_summary">Ringkasan temuan</label>
              <textarea id="temuan_summary" className={inputClass} rows={3} value={form.temuan_summary} onChange={e => update('temuan_summary', e.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor="catatan_hrga">Catatan HRGA</label>
              <textarea id="catatan_hrga" className={inputClass} rows={3} value={form.catatan_hrga} onChange={e => update('catatan_hrga', e.target.value)} />
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button type="button" disabled={submitting} onClick={() => router.push('/dashboard/monitoring-mcu')} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60">
                Batal
              </button>
              <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#003d79] px-5 py-3 text-sm font-bold text-white hover:bg-[#002d5a] disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {submitting ? 'Menyimpan…' : 'Simpan MCU'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  )
}
