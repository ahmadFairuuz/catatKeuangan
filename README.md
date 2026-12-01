# CatatKeuangan — Personal Finance Tracker PWA (AI-Powered)

Aplikasi pencatat keuangan pribadi berbasis **Progressive Web App (PWA)** dengan sinkronisasi *cloud* untuk single-user agar data tersinkron otomatis antara **iOS (Safari / Home Screen)**, **Android (Chrome / Home Screen)**, dan **Web Browser**. Dirancang agar **100% gratis** di-host pada **Vercel (Hobby tier)** dan **Neon PostgreSQL (Free tier)**, serta terintegrasi **Google Gemini API (Multimodal)** untuk scan struk belanja dan catat transaksi lewat suara.

---

## Fitur Utama

### Phase 1 — Core MVP
- **Single-User Lock & Cloud Sync:** Proteksi passcode/PIN di sisi server agar saldo dan transaksi aman serta langsung tersinkron lintas perangkat lewat Neon PostgreSQL.
- **PWA Penuh:** Bisa di-install ke Home Screen iOS & Android (`standalone` mode).
- **Multi-Dompet & Transaksi CRUD:** Pisah saldo *Tunai*, *Bank*, dan *E-Wallet* dengan tipe `expense`, `income`, dan `transfer` antar-dompet.
- **AI Receipt Scanner:** Foto struk lewat kamera belakang/galeri, kompresi gambar client-side (`max 1024px`, JPEG `0.8`), lalu ekstrak merchant, nominal total, pecahan item struk, kategori, dan tanggal via Gemini API.
- **AI Voice Expense Logger:** Rekam suara lintas OS (`audio/webm` di Android/Chrome & `audio/mp4`/`m4a` di iOS/Safari) dengan parsing multi-transaksi sekaligus dan dukungan slang Rupiah (`rb`, `k`, `goceng`, `ceban`, `gopek`).
- **Editable Review Modal & Dropdown Rincian:** Review, edit, pilih dompet, atau edit pecahan item struk sebelum disimpan permanen ke database, lengkap dengan dropdown rincian item di halaman Riwayat.
- **Dashboard & Riwayat:** Ringkasan total saldo, saldo per dompet, pemasukan vs pengeluaran bulanan, grafik donat/batang pengeluaran per kategori (Recharts), dan filter riwayat transaksi.

### Phase 2 — Enhancement (Roadmap)
- **Daily Safe-to-Spend ("Jatah Aman Harian")**
- **Smart Split Bill & Piutang Tracker** (beserta salin rincian WhatsApp)
- **Offline-First Queue** (`IndexedDB` + Background Sync)
- **Natural Language Query ("Tanya Dompet")**
- **PWA Home Screen Shortcuts** (`/quick/scan`, `/quick/voice`, `/quick/manual`)

---

## Tech Stack
- **Frontend:** React 19 + TypeScript + Vite + `vite-plugin-pwa` + Tailwind CSS v4 + Recharts
- **Backend:** Vercel Serverless Functions (`/api/v1/*`) + Drizzle ORM
- **Database:** Neon PostgreSQL (serverless free tier)
- **AI Engine:** Google Gemini API (Multimodal Vision & Audio dengan Structured Output `responseSchema`)

---

## Dokumentasi Project
- Spesifikasi lengkap, data model, & kontrak API: [`docs/requirement.md`](docs/requirement.md)
- Roadmap & checklist pengerjaan: [`docs/task.md`](docs/task.md)

---

## Environment Variables
Seluruh secret di bawah ini **wajib** hanya disimpan di `.env` lokal atau Environment Variables dashboard Vercel (jangan pernah memakai prefix `VITE_` untuk key sensitif agar tidak bocor ke bundle browser):

```env
DATABASE_URL=postgresql://...
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-3.8-flash
# Opsional: daftar model cadangan dipisah koma jika model utama sedang high demand / limit
GEMINI_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-3.6-flash,gemini-4-hydrogen
APP_PASSCODE_HASH=scrypt:...
AUTH_SECRET=random-long-secret-string
```

Untuk membuat nilai `APP_PASSCODE_HASH` secara lokal tanpa menyimpan password asli, jalankan:
```bash
npm run hash-passcode
```

---

## Menjalankan Secara Lokal

1. Install dependencies:
   ```bash
   npm install
   ```
2. Sinkronkan schema Drizzle ke Neon PostgreSQL:
   ```bash
   npx drizzle-kit push
   ```
3. Jalankan server lokal (gunakan Vercel CLI agar `/api/v1/*` ikut berjalan bareng Vite):
   ```bash
   npx vercel dev
   ```
4. Build production & cek lint:
   ```bash
   npm run build
   npm run lint
   npm run preview
   ```

---

## Deploy Gratis (Vercel + Neon PostgreSQL)
1. Buat project database gratis di **Neon** dan salin connection string (pooled) ke `DATABASE_URL`.
2. Buat API Key gratis di **Google AI Studio** untuk `GEMINI_API_KEY`.
3. Import repository ini ke **Vercel** (Hobby / Free Tier).
4. Tambahkan `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `APP_PASSCODE_HASH`, dan `AUTH_SECRET` (serta opsional `GEMINI_FALLBACK_MODELS`) di **Vercel Project Settings -> Environment Variables**.
5. Jalankan `npx drizzle-kit push` dari lokal setiap ada perubahan di `db/schema.ts`, lalu deploy / `git push` ke GitHub.
6. Verifikasi koneksi database production di `https://<domain-vercel>/api/v1/health` (harus mengembalikan `{"ok":true,"db":"connected"}`).
7. Buka URL app dari **Safari (iOS)** -> Share -> *Add to Home Screen*, atau **Chrome (Android)** -> Menu -> *Install App* untuk mode PWA `standalone`.
