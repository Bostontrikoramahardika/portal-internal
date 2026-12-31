# Fase A — Kontrol Aplikasi, Doctor, Histori & Gerbang Anti-Penyimpangan

Dokumen pendamping kerangka revisi di Drive:
`00A - REVISI KERANGKA DASAR (kontrol aplikasi dulu).docx`.
Urutan kerja: **Kontrol aplikasi → Keamanan → Penyimpanan data → Desain & struktur halaman**.

## Yang ditambahkan pada langkah pertama ini

1. **Inventaris akses** (`app/lib/access-inventory.json`, dibuat oleh `scripts/app-control.mjs`)
   - Semua route API (`app/api/**/route.ts`) dan halaman (`app/**/page.tsx`) terdaftar dengan
     klasifikasi: `login`, `publik-login`, `publik`, `publik-callback`, `cron-secret`, `dev-test`,
     atau `legacy-review` (route lama yang auth-nya belum terdeteksi — dibekukan apa adanya,
     wajib diklasifikasi manual pada lanjutan Fase A; **dilarang bertambah**).
   - Per route dicatat juga metode HTTP, terdeteksi auth atau tidak, dan memakai service-role atau tidak.
2. **Gerbang kontrol** (`npm run check:control`, masuk ke dalam `npm run doctor` / CI)
   Menolak PR bila:
   - ada route/halaman baru yang belum masuk inventaris, atau route/halaman hilang/berubah jalur;
   - auth terdeteksi pada route turun (dari terproteksi menjadi tidak);
   - jumlah emoji di `.tsx`, kelas hex arbitrer, warna hex unik, atau halaman tanpa `PageHeader` **bertambah** dari baseline;
   - ada file skrip/patch/txt/html **baru** di root repo (tersangka salah upload);
   - token tema resmi berubah (pama blue `#003d79`, pama yellow `#fdb913`, `--btm-navy`, `--btm-bg`).
   Perbaikan yang *menurunkan* angka selalu lolos. Memperbarui baseline hanya bila disengaja:
   `npm run inventory:access` lalu tinjau diff JSON-nya di PR.
3. **Halaman Doctor** (`/dashboard/doctor`, khusus Super Admin, API `/api/doctor/*` memakai `requireSuperAdmin`)
   - Menampilkan: kelengkapan env (hanya boolean ada/tidak, nilai tidak pernah dikirim), ringkasan
     inventaris, baseline anti-penyimpangan, token tema, 3 histori terbaru, commit terdeploy.
   - Tombol **Unduh laporan** (JSON). Tombol **Karantina file nyasar** hanya aktif di mode lokal/dev:
     file skrip/patch baru di root dipindah ke `.quarantine/` untuk ditinjau manusia.
     Di production Doctor bersifat read-only — perbaikan selalu lewat branch/PR.
4. **Halaman Histori Perubahan** (`/dashboard/histori`)
   - Sumber data: `app/lib/change-history.ts`. Aturan: entri tidak pernah dihapus; setiap perubahan
     besar menambah 1 entri pada PR yang sama (tanggal, kategori, status live/pr/branch/rencana,
     commit, file terkait, cara rollback).
5. **Menu sidebar** Doctor & Histori hanya tampil untuk Super Admin (fallback di `app/dashboard/layout.tsx`;
   menu DB tetap bisa dikelola lewat Kelola Akses).

## Batas langkah ini (sengaja, agar aman)

- Klasifikasi `legacy-review` **belum** diubah perilakunya — route-route itu dibekukan sebagai
  daftar tunggakan klasifikasi manual Fase A (persetujuan katalog permission & allowlist publik
  oleh pemilik aplikasi adalah gerbang sebelum guard per-route diperketat).
- Gerbang ini membekukan keadaan sekarang (ratchet): tidak mengizinkan *kemunduran*, tetapi juga
  tidak memaksa perbaikan massal dalam satu PR. Perbaikan dilakukan per modul, baseline ikut turun.

## Perintah

```powershell
npm run inventory:access   # tulis ulang inventaris (hanya bila disengaja)
npm run check:control      # cek anti-penyimpangan
npm run doctor             # routes -> kontrol -> typecheck -> test -> build
```
