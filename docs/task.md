# Task - Personal Finance Tracker PWA (AI-Powered)

## Phase 1: Setup & Infrastruktur Gratis (Vercel + Neon + PWA)
- [x] Initialize React + TypeScript project dengan Vite
- [x] Konfigurasi Tailwind CSS v4
- [x] Setup `vite-plugin-pwa` (`manifest.json`, Service Worker, ikon aplikasi, mode `standalone`)
- [x] Setup Neon PostgreSQL project & environment variables (`DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `APP_PASSCODE`, `AUTH_SECRET`)
- [x] Setup Drizzle ORM + schema `wallets` & `transactions` + migrasi awal
- [x] Setup struktur Vercel Serverless API (`/api/v1/*`) & test deploy awal ke Vercel (free tier)

## Phase 2: Single-User Auth, Multi-Dompet & Transaksi Manual (MVP Core)
- [x] Implementasi single-user PIN/Passcode auth (`/api/v1/auth/login`, `/api/v1/auth/logout`, `/api/v1/auth/me` + halaman lock screen)
- [x] API & UI manajemen Multi-Dompet (`cash`, `bank`, `ewallet`) + kalkulasi saldo berjalan per dompet
- [x] API & UI CRUD transaksi (`expense`, `income`, `transfer` antar-dompet) + validasi input lengkap
- [x] Halaman riwayat transaksi dengan filter kategori, tipe, dompet, & rentang tanggal + halaman edit/hapus transaksi

## Phase 3: AI Receipt Scanner, AI Voice Logger & Review Modal (MVP AI)
- [x] Endpoint `POST /api/v1/transactions/parse-media` (terima multipart <= 4MB, kirim ke Gemini API dengan `responseSchema` + ekstraksi pecahan item struk)
- [x] AI Receipt Scanner: akses kamera belakang (`capture="environment"`) / galeri + kompresi gambar client-side via HTML5 Canvas (`max 1024px`, JPEG `0.8`)
- [x] AI Voice Expense Logger: `MediaRecorder` lintas OS (`audio/webm` Android/Chrome & `audio/mp4`/`m4a` iOS/Safari) + parsing multi-transaksi & slang Rupiah (`rb`, `k`, `goceng`, `ceban`, `gopek`)
- [x] Editable Review Before Save Modal & Dropdown Rincian Riwayat (edit transaksi & pecahan item struk, pilih dompet, tombol **Simpan Semua**, serta dropdown rincian item di halaman Riwayat)

## Phase 4: Dashboard Ringkasan & Mobile-First Polish (MVP UI)
- [ ] Dashboard utama: Total Saldo keseluruhan, rincian saldo per dompet, Total Pemasukan vs Pengeluaran bulan berjalan
- [ ] Grafik donat/batang persentase pengeluaran per kategori (Recharts) + daftar transaksi terbaru
- [ ] Polish desain mobile-first (`360px+`, touch target `44px`, font `16px+`) & finalisasi konfirmasi taste guardrails

## Phase 5: Testing & Deploy MVP
- [ ] Test end-to-end di iOS Safari (Add to Home Screen, kamera struk, rekam suara `mp4`/`m4a`) & Android Chrome (PWA install, kamera struk, rekam suara `webm`)
- [ ] Verifikasi sinkronisasi real-time antar perangkat via Neon PostgreSQL di production Vercel
- [ ] Update catatan penggunaan & konfigurasi production jika ada penyesuaian env/deploy

## Phase 6: Enhancement Features (Post-MVP)
- [ ] Daily Safe-to-Spend ("Jatah Aman Harian") + tabel `budgets` & `recurring_bills`
- [ ] Smart Split Bill & Piutang Tracker (tabel `receivables` status `unpaid`/`paid` + tombol salin rincian WhatsApp)
- [ ] Offline-First Queue (`IndexedDB` + Background Sync `pending_sync` untuk transaksi manual & antrean media)
- [ ] Natural Language Query ("Tanya Dompet") via Gemini JSON filter ke query Drizzle ORM
- [ ] PWA Home Screen Shortcuts di `manifest.json` (`/quick/scan`, `/quick/voice`, `/quick/manual`)
