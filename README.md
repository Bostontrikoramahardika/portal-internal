This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Pemeriksaan sebelum rilis

Gunakan Node.js 22.13.0 atau lebih baru. Sebelum perubahan dibagikan atau dirilis, jalankan dari folder proyek:

```bash
npm ci
npm run doctor
```

`doctor` memeriksa tautan halaman internal, kesalahan TypeScript, test otomatis (`npm test`, vitest — logika murni absensi/timezone/jabatan/permission), lalu build produksi.

Test otomatis bisa juga dijalankan sendiri dengan `npm test` (tanpa perlu kredensial database). Jika salah satu pemeriksaan gagal, jangan rilis dulu; perbaiki file dan jalankan kembali. Build pemeriksaan memakai nilai Supabase dummy dan tidak tersambung ke database produksi.

Workflow GitHub juga menjalankan pemeriksaan ini pada pull request. Agar perubahan gagal tidak bisa masuk ke `main`, aktifkan branch protection dan wajibkan status check **Typecheck and production build**. Uji juga Preview deployment sebelum mengubah aplikasi produksi.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

 

  

  
