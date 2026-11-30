# CatatKeuangan — Personal Finance Tracker PWA (AI-Powered)

Aplikasi pencatat keuangan pribadi berbasis **Progressive Web App (PWA)** dengan sinkronisasi *cloud* untuk single-user agar data tersinkron otomatis antara **iOS (Safari / Home Screen)**, **Android (Chrome / Home Screen)**, dan **Web Browser**. Dirancang agar **100% gratis** di-host pada **Vercel (Hobby tier)** dan **Neon PostgreSQL (Free tier)**, serta terintegrasi **Google Gemini API (Multimodal)** untuk scan struk belanja dan catat transaksi lewat suara.

---

## Fitur Utama

### Phase 1 — Core MVP
- **Single-User Lock & Cloud Sync:** Proteksi passcode/PIN di sisi server agar saldo dan transaksi aman serta langsung tersinkron lintas perangkat lewat Neon PostgreSQL.
- **PWA Penuh:** Bisa di-install ke Home Screen iOS & Android (`standalone` mode).
- **Multi-Dompet & Transaksi CRUD:** Pisah saldo *Tunai*, *Bank*, dan *E-Wallet* dengan tipe `expense`, `income`, dan `transfer` antar-dompet.
- **AI Receipt Scanner:** Foto struk lewat kamera belakang/galeri, kompresi gambar client-side (`max 1024px`, JPEG `0.8`), lalu ekstrak merchant, nominal, kategori, dan tanggal via Gemini API.
- **AI Voice Expense Logger:** Rekam suara lintas OS (`audio/webm` di Android/Chrome & `audio/mp4`/`m4a` di iOS/Safari) dengan parsing multi-transaksi sekaligus dan dukungan slang Rupiah (`rb`, `k`, `goceng`, `ceban`, `gopek`).
- **Editable Review Modal:** Review, edit, pilih dompet, atau hapus item hasil parsing AI sebelum disimpan permanen ke database.
- **Dashboard & Riwayat:** Ringkasan total saldo, saldo per dompet, pemasukan vs pengeluaran bulanan, grafik pengeluaran per kategori, dan filter riwayat transaksi.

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
GEMINI_MODEL=gemini-2.5-flash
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
2. Jalankan development server (saat sudah ada API serverless, bisa jalankan via Vercel CLI `vercel dev` agar `/api/v1/*` ikut berjalan lokal):
   ```bash
   npm run dev
   ```
3. Build production & cek lint:
   ```bash
   npm run build
   npm run lint
   npm run preview
   ```

---

## Deploy Gratis (Vercel + Neon PostgreSQL)
1. Buat project database gratis di **Neon** dan salin connection string ke `DATABASE_URL`.
2. Buat API Key gratis di **Google AI Studio** untuk `GEMINI_API_KEY`.
3. Import repository ini ke **Vercel** (Hobby / Free Tier).
4. Tambahkan `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `APP_PASSCODE_HASH`, dan `AUTH_SECRET` di **Vercel Project Settings -> Environment Variables**.
5. Deploy, lalu jalankan migrasi Drizzle ke Neon PostgreSQL dan buka URL app dari Safari (iOS) atau Chrome (Android) untuk *Add to Home Screen*.
