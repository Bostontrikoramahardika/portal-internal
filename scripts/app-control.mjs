// Gerbang kontrol aplikasi (Fase A) — anti-penyimpangan jalur, desain, tema.
//
// Mode:
//   node scripts/app-control.mjs check      (default, dipakai CI/doctor)
//   node scripts/app-control.mjs inventory   (tulis ulang baseline, hanya bila disengaja)
//   node scripts/app-control.mjs quarantine  (lokal saja: pindah file skrip nyasar baru ke .quarantine/)
//
// Prinsip: baseline di app/lib/access-inventory.json membekukan keadaan yang
// disetujui. Perubahan yang membuat keadaan lebih buruk (route/halaman baru
// tak terdaftar, auth menurun, emoji/hex arbitrer/file nyasar di root
// bertambah, tema berubah) membuat check GAGAL. Perbaikan yang menurunkan
// angka selalu lolos. Memperbarui baseline = keputusan sadar lewat PR.
import { mkdirSync, readFileSync, renameSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INVENTORY_PATH = join(ROOT, 'app/lib/access-inventory.json')
const MODE = process.argv[2] || 'check'

// Tema yang dikunci. Mengubah nilai di sini = mengubah hukum tema, harus lewat PR sadar.
const APPROVED_THEME = {
  pamaBlue: '#003d79',
  pamaYellow: '#fdb913',
  btmNavy: '#003d79',
  btmBg: '#f4f7fa',
}

// File config sah di root yang bentuknya seperti skrip, dikecualikan dari daftar nyasar.
const ROOT_CONFIG_ALLOWLIST = new Set(['eslint.config.mjs', 'postcss.config.mjs'])

// Klasifikasi eksplisit untuk route yang memang publik/cron/dev.
// Route lain: auth terdeteksi -> 'login'; tidak -> 'legacy-review' (dibekukan, wajib ditinjau Fase A).
const ROUTE_CLASS_OVERRIDES = new Map([
  ['/api/auth/login', 'publik-login'],
  ['/api/auth/logout', 'publik-login'],
  ['/api/auth/google/callback', 'publik-callback'],
  ['/api/cron/reminder-h1', 'cron-secret'],
  ['/api/cron/gps-cleanup', 'cron-secret'],
  ['/api/attendance/auto-clockout', 'cron-secret'],
  ['/api/public/sites', 'publik'],
  ['/api/gdrive/test', 'dev-test'],
  ['/api/parts-catalog/share-all-public', 'legacy-review'],
])

const PAGE_EXCEPTION_REASONS = new Map([
  ['/', 'halaman root/publik'],
  ['/scan/[qr_token]', 'alur scan QR ber-token'],
  ['/test-gdrive', 'halaman uji dev'],
  ['/debug-apd', 'halaman debug dev'],
  ['/dashboard/test-google', 'halaman uji dev di dashboard'],
  ['/dashboard/preview-ui', 'halaman preview desain di dashboard'],
])

const AUTH_RE = /requireAuth|requireSuperAdmin|getSessionFromRequest|getSession\(|loginByNrp|CRON_SECRET/
const METHOD_RE = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/gu
const ARB_HEX_RE = /(?:bg|text|border)-\[#([0-9a-fA-F]{3,8})\]/g

function read(file) {
  return readFileSync(join(ROOT, file), 'utf8')
}

// Path hasil relative() memakai backslash di Windows; yang disimpan di
// inventaris selalu format URL ber-slash agar identik di Windows & Linux/CI.
function toPosix(p) {
  return p.split(sep).join('/').split('\\').join('/')
}

function gitignoredRootNames() {
  const giPath = join(ROOT, '.gitignore')
  if (!existsSync(giPath)) return new Set()
  return new Set(
    readFileSync(giPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith('!') && !l.includes('/') && !l.includes('*'))
  )
}

function walk(dir, exts) {
  const out = []
  const abs = join(ROOT, dir)
  if (!existsSync(abs)) return out
  for (const ent of readdirSync(abs, { withFileTypes: true })) {
    const rel = `${dir}/${ent.name}`
    if (ent.isDirectory()) out.push(...walk(rel, exts))
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(rel)
  }
  return out.sort()
}

function scanRoutes() {
  return walk('app/api', ['route.ts']).map((file) => {
    const path = '/' + toPosix(relative('app', file)).replace(/\/route\.ts$/, '')
    const src = read(file)
    const methods = [...new Set([...src.matchAll(METHOD_RE)].map((m) => m[1]))].sort()
    const authDetected = AUTH_RE.test(src)
    let classification = ROUTE_CLASS_OVERRIDES.get(path)
    if (!classification) classification = authDetected ? 'login' : 'legacy-review'
    return { path, methods, authDetected, serviceRole: src.includes('supabaseAdmin'), classification }
  })
}

function scanPages() {
  return walk('app', ['page.tsx']).map((file) => {
    const rel = toPosix(relative('app', file))
    const path = rel === 'page.tsx' ? '/' : '/' + rel.replace(/\/page\.tsx$/, '')
    const usesPageHeader = read(file).includes('PageHeader')
    let classification
    let exceptionReason = null
    if (PAGE_EXCEPTION_REASONS.has(path)) {
      classification = path.startsWith('/dashboard') ? 'dashboard-pengecualian' : 'pengecualian'
      exceptionReason = PAGE_EXCEPTION_REASONS.get(path)
    } else if (path.startsWith('/dashboard')) {
      classification = 'dashboard'
    } else if (usesPageHeader) {
      classification = 'ber-pageheader'
    } else {
      classification = 'pengecualian'
      exceptionReason = 'halaman non-dashboard tanpa PageHeader (legacy dibekukan)'
    }
    return { path, usesPageHeader, classification, exceptionReason }
  })
}

function scanMetrics(pages) {
  let emojiOccurrences = 0
  let emojiFiles = 0
  const hexSet = new Set()
  let arbitraryHexClasses = 0
  for (const file of walk('app', ['.tsx'])) {
    const src = read(file)
    const em = src.match(EMOJI_RE)
    if (em) { emojiOccurrences += em.length; emojiFiles += 1 }
    for (const m of src.matchAll(ARB_HEX_RE)) {
      arbitraryHexClasses += 1
      hexSet.add('#' + m[1].toLowerCase())
    }
  }
  const ignoredNames = gitignoredRootNames()
  const strayRootFiles = readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .filter((n) => /\.(js|cjs|mjs|ps1|patch|txt|html)$/i.test(n) && !ROOT_CONFIG_ALLOWLIST.has(n) && !ignoredNames.has(n))
    .sort()
  return {
    emojiOccurrences,
    emojiFiles,
    arbitraryHexClasses,
    arbitraryHexUnique: hexSet.size,
    pagesWithoutPageHeader: pages.filter((p) => !p.usesPageHeader).length,
    strayRootFiles,
  }
}

function scanTheme() {
  const tw = existsSync(join(ROOT, 'tailwind.config.ts')) ? read('tailwind.config.ts') : ''
  const css = existsSync(join(ROOT, 'app/globals.css')) ? read('app/globals.css') : ''
  const pick = (src, re) => {
    const m = src.match(re)
    return m ? m[1].toLowerCase() : null
  }
  return {
    pamaBlue: pick(tw, /blue:\s*"(#[0-9a-fA-F]{6})"/),
    pamaYellow: pick(tw, /yellow:\s*"(#[0-9a-fA-F]{6})"/),
    btmNavy: pick(css, /--btm-navy:\s*(#[0-9a-fA-F]{6})/),
    btmBg: pick(css, /--btm-bg:\s*(#[0-9a-fA-F]{6})/),
  }
}

function buildInventory() {
  const pages = scanPages()
  return {
    version: 1,
    routes: scanRoutes(),
    pages,
    baseline: scanMetrics(pages),
    themeTokens: scanTheme(),
  }
}

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}'
  }
  return JSON.stringify(value)
}

function check() {
  const errors = []
  if (!existsSync(INVENTORY_PATH)) {
    console.error('GAGAL: app/lib/access-inventory.json tidak ada. Jalankan: node scripts/app-control.mjs inventory')
    process.exit(1)
  }
  const inv = JSON.parse(readFileSync(INVENTORY_PATH, 'utf8'))
  const fresh = buildInventory()

  if (stable(fresh.routes) !== stable(inv.routes)) {
    const invPaths = new Map((inv.routes || []).map((r) => [r.path, r]))
    const freshPaths = new Map(fresh.routes.map((r) => [r.path, r]))
    for (const p of freshPaths.keys()) if (!invPaths.has(p)) errors.push(`route BARU belum terdaftar di inventaris: ${p}`)
    for (const p of invPaths.keys()) if (!freshPaths.has(p)) errors.push(`route di inventaris HILANG/berubah jalur: ${p}`)
    for (const [p, r] of freshPaths) {
      const o = invPaths.get(p)
      if (o && stable(o) !== stable(r)) {
        errors.push(`route ${p} berubah dari baseline (auth=${o.authDetected} klasifikasi=${o.classification} methods=${(o.methods||[]).join(',')}) menjadi (auth=${r.authDetected} klasifikasi=${r.classification} methods=${r.methods.join(',')})`)
      }
    }
  }
  if (stable(fresh.pages) !== stable(inv.pages)) {
    const invPaths = new Map((inv.pages || []).map((r) => [r.path, r]))
    const freshPaths = new Map(fresh.pages.map((r) => [r.path, r]))
    for (const p of freshPaths.keys()) if (!invPaths.has(p)) errors.push(`halaman BARU belum terdaftar di inventaris: ${p}`)
    for (const p of invPaths.keys()) if (!freshPaths.has(p)) errors.push(`halaman di inventaris HILANG/berubah jalur: ${p}`)
    for (const [p, r] of freshPaths) {
      const o = invPaths.get(p)
      if (o && stable(o) !== stable(r)) errors.push(`halaman ${p} berubah dari baseline (PageHeader=${o.usesPageHeader}) menjadi (${r.usesPageHeader})`)
    }
  }

  const b = inv.baseline || fresh.baseline
  const inc = (label, now, before) => {
    if (now > before) errors.push(`${label} BERTAMBAH: ${before} -> ${now} (baseline tidak boleh naik)`)
  }
  inc('emoji di .tsx', fresh.baseline.emojiOccurrences, b.emojiOccurrences)
  inc('file .tsx ber-emoji', fresh.baseline.emojiFiles, b.emojiFiles)
  inc('kelas hex arbitrer', fresh.baseline.arbitraryHexClasses, b.arbitraryHexClasses)
  inc('warna hex unik arbitrer', fresh.baseline.arbitraryHexUnique, b.arbitraryHexUnique)
  inc('halaman tanpa PageHeader', fresh.baseline.pagesWithoutPageHeader, b.pagesWithoutPageHeader)
  const knownStray = new Set(b.strayRootFiles || [])
  for (const f of fresh.baseline.strayRootFiles) {
    if (!knownStray.has(f)) errors.push(`file skrip/patch BARU di root (tersangka salah upload): ${f}`)
  }

  for (const [k, approved] of Object.entries(APPROVED_THEME)) {
    if (fresh.themeTokens[k] !== approved) {
      errors.push(`tema menyimpang pada token ${k}: sekarang ${fresh.themeTokens[k]}, tema resmi ${approved}`)
    }
  }

  if (errors.length) {
    console.error('\nGAGAL KONTROL APLIKASI — perubahan menyimpang dari baseline:')
    for (const e of errors) console.error(' - ' + e)
    console.error('\nBila perubahan memang disengaja: tinjau daftar di atas, perbaiki kodenya,')
    console.error('lalu perbarui baseline dengan: node scripts/app-control.mjs inventory')
    process.exit(1)
  }
  const legacy = fresh.routes.filter((r) => r.classification === 'legacy-review').length
  console.log(`LULUS KONTROL APLIKASI: ${fresh.routes.length} route, ${fresh.pages.length} halaman terdaftar; ` +
    `legacy-review=${legacy}; emoji=${fresh.baseline.emojiOccurrences}; hex arbitrer=${fresh.baseline.arbitraryHexClasses}; ` +
    `halaman tanpa PageHeader=${fresh.baseline.pagesWithoutPageHeader}; tema sesuai kunci.`)
}

function quarantine() {
  if (!existsSync(INVENTORY_PATH)) {
    console.error('GAGAL: app/lib/access-inventory.json tidak ada. Jalankan mode inventory dulu.')
    process.exit(1)
  }
  const inv = JSON.parse(readFileSync(INVENTORY_PATH, 'utf8'))
  const known = new Set(inv.baseline?.strayRootFiles || [])
  const fresh = buildInventory()
  const strays = fresh.baseline.strayRootFiles.filter((n) => !known.has(n))
  if (!strays.length) {
    console.log('Tidak ada file skrip/patch nyasar baru di root. Folder kerja sudah bersih dari sisi gerbang ini.')
    return
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = join(ROOT, '.quarantine', 'cli-' + stamp)
  mkdirSync(dir, { recursive: true })
  for (const name of strays) renameSync(join(ROOT, name), join(dir, name))
  console.log('DIPINDAH KE KARANTINA (.quarantine/cli-' + stamp + '/):')
  for (const n of strays) console.log(' - ' + n)
  console.log('File tidak dihapus dan tidak masuk git (.quarantine/ di-gitignore). Tinjau, lalu pindah/hapus manual bila tidak perlu.')
}

if (MODE === 'inventory') {
  const inv = buildInventory()
  writeFileSync(INVENTORY_PATH, JSON.stringify(inv, null, 2) + '\n', 'utf8')
  console.log(`Inventaris ditulis: ${inv.routes.length} route, ${inv.pages.length} halaman -> app/lib/access-inventory.json`)
} else if (MODE === 'check') {
  check()
} else if (MODE === 'quarantine') {
  quarantine()
} else {
  console.error(`Mode tidak dikenal: ${MODE}. Pakai: check | inventory | quarantine`)
  process.exit(1)
}
