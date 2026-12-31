import { spawnSync } from 'node:child_process'

const [major, minor] = process.versions.node.split('.').map(Number)
const supported = major > 22 || (major === 22 && minor >= 13)

console.log(`\nPortal doctor — Node.js ${process.versions.node}`)
if (!supported) {
  console.error('GAGAL: aplikasi membutuhkan Node.js 22.13.0 atau lebih baru.')
  console.error('Perbarui Node.js, buka terminal baru, lalu jalankan kembali: npm run doctor')
  process.exit(1)
}

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function runStep(label, args, extraEnv = {}) {
  console.log(`\n=== ${label} ===`)
  const result = spawnSync(npmCommand, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  })
  if (result.error) {
    console.error(`GAGAL menjalankan ${label}: ${result.error.message}`)
    return false
  }
  if (result.status !== 0) {
    console.error(`GAGAL: ${label} menemukan masalah (kode ${result.status ?? 'tidak tersedia'}).`)
    return false
  }
  console.log(`LULUS: ${label}`)
  return true
}

const checks = [
  ['Pemeriksaan tautan halaman', ['run', 'check:routes']],
  // Fase A: gerbang anti-penyimpangan — route/halaman baru wajib terdaftar
  // di inventaris akses; auth tidak boleh menurun; emoji/hex arbitrer/file
  // nyasar di root tidak boleh bertambah; token tema terkunci.
  ['Kontrol aplikasi & anti-penyimpangan', ['run', 'check:control']],
  ['Pemeriksaan TypeScript', ['run', 'typecheck']],
  // FASE 2: test otomatis logika murni (absensi-kode, timezone, jabatan-role,
  // permissions, drive-url, log). Jalan tanpa kredensial DB/network.
  ['Test otomatis (vitest)', ['run', 'test']],
]

for (const [label, args] of checks) {
  if (!runStep(label, args)) {
    console.error('\nPortal doctor berhenti. Jangan rilis perubahan ini sebelum masalah diperbaiki.')
    process.exit(1)
  }
}

// Build menggunakan nilai dummy agar pemeriksaan lokal/CI tidak tersambung ke database produksi.
const buildOnlyEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'doctor-placeholder-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'doctor-placeholder-service-role-key',
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  NEXT_TELEMETRY_DISABLED: '1',
}

if (!runStep('Build produksi', ['run', 'build'], buildOnlyEnv)) {
  console.error('\nPortal doctor berhenti. Build gagal; jangan rilis perubahan ini.')
  process.exit(1)
}

console.log('\nSEHAT: pemeriksaan tautan, TypeScript, test otomatis, dan build produksi semuanya lulus.')
