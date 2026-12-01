# Requirement - Personal Finance Tracker PWA (AI-Powered)

## 1. Overview & Goals
Aplikasi pencatat keuangan pribadi berbasis **Progressive Web App (PWA)** dengan sinkronisasi *cloud* untuk **single-user** sehingga dapat digunakan secara mulus dan bergantian di perangkat **iOS (Safari / iOS Home Screen)**, **Android (Chrome / Android Home Screen)**, dan **Web Browser** dengan seluruh data tersimpan di satu database cloud.

Aplikasi mengintegrasikan **Google Gemini API (Multimodal)** melalui backend untuk mempercepat pencatatan transaksi harian melalui **foto struk belanja (Receipt OCR/Vision)** dan **input suara alami (Voice-to-Transaction)**, serta dioptimalkan agar **100% gratis** di-host menggunakan Vercel (Hobby free tier) dan Neon PostgreSQL (free tier).

---

## 2. Tech Stack & Architecture
- **Frontend:** React 19 + TypeScript + Vite + `vite-plugin-pwa` + Tailwind CSS v4 + Recharts
- **Backend:** Vercel Serverless Functions (`/api/v1/*`, Node.js/TypeScript dalam repo yang sama) + Drizzle ORM
- **Database:** Neon PostgreSQL (serverless, scale-to-zero, free tier 0.5 GB)
- **AI Engine:** Google Gemini API (Multimodal Vision & Audio) via server-side `generateContent` endpoint dengan Structured Output (`responseMimeType: "application/json"` & `responseSchema`). Model dikonfigurasi lewat environment variable `GEMINI_MODEL` (misalnya `gemini-2.5-flash` atau model multimodal terbaru yang aktif di Google AI Studio).
- **Security Rule:** Seluruh pemanggilan Gemini API, koneksi database, dan verifikasi autentikasi **wajib** berjalan di backend Vercel Serverless Functions (`GEMINI_API_KEY`, `DATABASE_URL`, `APP_PASSCODE`, dan `AUTH_SECRET` disimpan di environment variable server, dilarang keras mengekspos key/secret di sisi frontend).

---

## 3. Core MVP Features (Phase 1 — Prioritas Utama)

### 3.1 Single-User Access & Sinkronisasi Lintas Perangkat (iOS, Android, Web)
- Akses dilindungi **Single-User PIN / Passcode Lock** berbasis server (`APP_PASSCODE` diverifikasi backend untuk menerbitkan sesi token/HttpOnly cookie bertanda tangan `AUTH_SECRET`), sehingga hanya pemilik yang bisa mengakses dan mengubah data tanpa kerumitan registrasi multi-user.
- Karena seluruh transaksi dan dompet tersimpan di **Neon PostgreSQL**, saldo dan riwayat otomatis tersinkron lintas perangkat antara iPhone, Android, dan Web.
- Dukungan PWA penuh (`manifest.json`, Service Worker, ikon aplikasi, tampilan `standalone` tanpa address bar browser).

### 3.2 Manajemen Dompet & Transaksi Dasar (Manual CRUD)
- **Multi-Dompet (Wallets):** Mendukung pemisahan saldo untuk *Tunai* (`cash`), *Bank* (`bank`), dan *E-Wallet* (`ewallet`).
- **Jenis Transaksi:**
  1. `expense` (Pengeluaran — mengurangi saldo dompet sumber)
  2. `income` (Pemasukan — menambah saldo dompet tujuan)
  3. `transfer` (Pindah saldo antar-dompet dari `walletId` ke `destinationWalletId` tanpa memengaruhi laporan total pemasukan/pengeluaran bulanan)
- **Kategori Standar:** `Makan & Minum`, `Transportasi`, `Belanja Harian`, `Tagihan & Kos`, `Hiburan`, `Kesehatan`, `Ganti Mamah`, `Gaji`, `Bonus`, `Dari Bu Negara`, `Transfer`, `Lainnya`.
- **CRUD Lengkap:** Create, Read, Update, dan Delete transaksi beserta manajemen daftar dompet.

### 3.3 AI Receipt Scanner (Scan Struk Belanja)
- Tombol akses cepat kamera belakang (`<input type="file" accept="image/*" capture="environment">`) maupun pilih gambar dari galeri.
- **Client-Side Image Compression:** Frontend wajib mengecilkan resolusi foto (maksimal lebar `1024px`, kualitas JPEG `0.8`) menggunakan HTML5 Canvas sebelum diunggah ke backend agar proses cepat, hemat kuota, dan aman di bawah batas ukuran body Vercel Serverless.
- **AI Extraction:** Backend mengirim gambar ke Gemini API dengan `responseSchema` untuk mengekstrak:
  - Nama merchant / judul transaksi (`title`)
  - Nominal total akhir yang dibayar (`amount` dalam integer Rupiah)
  - Rincian pecahan item struk (`items`: array berisi `name`, `qty`, `price` integer Rupiah, opsional jika tersedia pada struk)
  - Kategori otomatis (`category` sesuai daftar kategori standar)
  - Tanggal transaksi dari struk (`date` format `YYYY-MM-DD`, kosong/fallback jika tidak terbaca)

### 3.4 AI Voice Expense Logger (Catat Pengeluaran via Suara)
- Tombol rekam suara tahan/klik menggunakan `MediaRecorder` API.
- **Kompatibilitas Lintas OS:** Frontend dan backend wajib mendukung format rekaman `audio/webm` (Chrome/Android) dan `audio/mp4` / `audio/m4a` (Safari/iOS).
- **Multi-Transaction Parsing:** Mampu memecah satu rekaman kalimat alami menjadi beberapa transaksi terpisah sekaligus (contoh: *"Tadi pagi beli kopi 22 ribu, isi bensin 35 ribu, sama bayar parkir 2 ribu"* menghasilkan 3 objek transaksi dalam array JSON).
- Mampu memahami slang nominal Rupiah sehari-hari (`rb`, `k`, `goceng` = 5000, `ceban` = 10000, `gopek` = 500).

### 3.5 Modal Konfirmasi Hasil AI (Review Before Save)
- Hasil parsing foto struk maupun suara **tidak boleh langsung disimpan permanen** ke database.
- Tampilkan daftar hasil ekstraksi AI dalam *editable review modal* sehingga pengguna dapat memilih dompet sumber dana, mengoreksi judul/nominal/kategori/tanggal serta rincian pecahan item (`name`, `qty`, `price`), atau menghapus item sebelum menekan tombol **Simpan Semua** (batch insert).

### 3.6 Dashboard Ringkasan Keuangan & Riwayat
- Menampilkan Total Saldo keseluruhan dan rincian saldo per dompet.
- Ringkasan Total Pemasukan vs Total Pengeluaran bulan berjalan.
- Grafik donat/batang persentase pengeluaran per kategori (Recharts) dan daftar transaksi terbaru.
- Halaman/tampilan riwayat transaksi terfilter berdasarkan kategori, tipe (`expense` / `income` / `transfer`), dompet, dan rentang tanggal (bulan/tahun), di mana transaksi dengan rincian pecahan struk tampil sebagai total nominal dan memiliki dropdown untuk membuka daftar itemnya.

---

## 4. Recommended Enhancement Features (Phase 2 — Pengembangan Lanjutan)

### 4.1 Daily Safe-to-Spend ("Jatah Aman Harian")
- Menghitung sisa anggaran harian secara dinamis berdasarkan: `(Target Budget Bulanan - Total Pengeluaran Bulan Ini - Tagihan Rutin Belum Dibayar) / Sisa Hari di Bulan Ini`.
- Menampilkan indikator visual (hijau/kuning/merah) pada kartu utama dashboard.

### 4.2 Smart Split Bill & Piutang Tracker
- Opsi menandai transaksi hasil scan struk atau voice sebagai **Patungan (Split Bill)**.
- Mencatat porsi pribadi sebagai `expense` dan menyimpan sisa tanggungan teman ke tabel `receivables` (Piutang) dengan status `unpaid` / `paid`, dilengkapi tombol salin teks rincian tagihan untuk dikirim ke WhatsApp.

### 4.3 Offline-First Queue (`IndexedDB` + Background Sync)
- Jika perangkat sedang offline, transaksi manual maupun antrean media (foto/audio) disimpan di `IndexedDB` lokal dengan status `pending_sync`.
- Otomatis melakukan sinkronisasi ke endpoint backend saat status jaringan kembali `online`.

### 4.4 Natural Language Query ("Tanya Dompet")
- Kolom pencarian berbasis bahasa alami di halaman transaksi yang mengirim pertanyaan pengguna ke Gemini API untuk diubah menjadi filter JSON terstruktur (`category`, `wallet_id`, `date_from`, `date_to`, `keyword`), lalu dieksekusi oleh query builder Drizzle ORM di backend.

### 4.5 PWA Home Screen Shortcuts
- Konfigurasi `shortcuts` pada `manifest.json` untuk akses 1-ketuk dari layar utama HP ke rute:
  - `/quick/scan` (Langsung buka kamera scan struk)
  - `/quick/voice` (Langsung buka perekam suara)
  - `/quick/manual` (Langsung buka form input cepat)

---

## 5. Data Model (TypeScript / Drizzle Schema Reference)

### Phase 1 Models
```typescript
type WalletType = "cash" | "bank" | "ewallet";
type TransactionType = "expense" | "income" | "transfer";
type TransactionSource = "manual" | "receipt" | "voice";
type TransactionCategory =
  | "Makan & Minum"
  | "Transportasi"
  | "Belanja Harian"
  | "Tagihan & Kos"
  | "Hiburan"
  | "Kesehatan"
  | "Ganti Mamah"
  | "Gaji"
  | "Bonus"
  | "Dari Bu Negara"
  | "Transfer"
  | "Lainnya";

interface Wallet {
  id: string;              // uuid
  name: string;            // misal: "Tunai", "BCA", "GoPay"
  type: WalletType;
  initialBalance: number;  // integer (rupiah, tanpa desimal)
  createdAt: string;       // ISO timestamp
  updatedAt: string;       // ISO timestamp
}

interface TransactionLineItem {
  name: string;
  qty: number;
  price: number;                 // subtotal baris item dalam integer rupiah
}

interface Transaction {
  id: string;                     // uuid
  walletId: string;               // FK -> wallets.id (sumber dana, atau tujuan untuk income)
  destinationWalletId?: string;   // FK -> wallets.id (khusus type === "transfer")
  type: TransactionType;
  title: string;                  // nama merchant / deskripsi singkat
  category: TransactionCategory;
  amount: number;                 // integer > 0 (rupiah, tanpa desimal)
  date: string;                   // ISO 8601 date: "2026-11-29"
  notes?: string;                 // optional
  items?: TransactionLineItem[] | null; // optional pecahan item struk
  source: TransactionSource;
  createdAt: string;              // ISO timestamp
  updatedAt: string;              // ISO timestamp
}
```

### Phase 2 Models
```typescript
interface Budget {
  id: string;
  month: string;           // format "YYYY-MM"
  targetAmount: number;    // integer rupiah
  createdAt: string;
  updatedAt: string;
}

interface RecurringBill {
  id: string;
  name: string;
  amount: number;          // integer rupiah
  dueDay: number;          // 1..31
  isPaidCurrentMonth: boolean;
  createdAt: string;
  updatedAt: string;
}

interface Receivable {
  id: string;
  transactionId?: string;  // FK -> transactions.id
  personName: string;
  amount: number;          // integer rupiah
  status: "unpaid" | "paid";
  notes?: string;
  createdAt: string;
  updatedAt: string;
}
```

---

## 6. Validasi Input
- `amount`: wajib, integer > 0 (Rupiah tanpa desimal).
- `type`: wajib, enum `"expense" | "income" | "transfer"`.
- `walletId`: wajib, harus merujuk ke wallet yang valid.
- `destinationWalletId`: wajib jika `type === "transfer"`, dan nilainya tidak boleh sama dengan `walletId`.
- `title`: wajib, string non-kosong setelah trim.
- `category`: wajib, sesuai daftar `TransactionCategory`.
- `date`: wajib, tanggal valid format ISO `YYYY-MM-DD`.

---

## 7. API Contract & Gemini JSON Schema Reference

### Auth Endpoints (Single-User Lock)
- `POST /api/v1/auth/login` — verifikasi passcode (`APP_PASSCODE`), set session cookie / kembalikan token.
- `POST /api/v1/auth/logout` — hapus session.
- `GET /api/v1/auth/me` — cek status autentikasi aktif.

### Wallet Endpoints
- `GET /api/v1/wallets` — daftar semua dompet beserta saldo berjalan hasil agregasi.
- `POST /api/v1/wallets` — tambah dompet baru.
- `PATCH /api/v1/wallets/:id` — ubah nama/tipe/saldo awal dompet.

### Transaction Endpoints
- `GET /api/v1/transactions` — list transaksi dengan filter query (`type`, `category`, `walletId`, `dateFrom`, `dateTo`).
- `POST /api/v1/transactions` — simpan satu transaksi atau array transaksi sekaligus (batch insert untuk tombol **Simpan Semua** pada Review Modal).
- `PATCH /api/v1/transactions/:id` — update transaksi.
- `DELETE /api/v1/transactions/:id` — hapus transaksi.

### AI Media Parsing Endpoint
- **URL:** `POST /api/v1/transactions/parse-media`
- **Headers:** `Authorization: Bearer <token>` (atau session cookie), `Content-Type: multipart/form-data`
- **Body:** `media` (file: `jpg,jpeg,png,webp,webm,mp4,m4a,mp3,ogg`, max `4MB` agar aman di bawah limit payload `4.5MB` Vercel Serverless Functions)
- **Expected Response (`200 OK`):**
```json
{
  "source_type": "receipt",
  "transactions": [
    {
      "title": "Berkaa Shop",
      "amount": 47000,
      "category": "Makan & Minum",
      "date": "2022-04-14",
      "type": "expense",
      "items": [
        { "name": "Nasi Ayam Geprek", "qty": 1, "price": 12000 },
        { "name": "Nasi Ayam Kremes", "qty": 1, "price": 15000 },
        { "name": "Nasi Goreng Spesial", "qty": 1, "price": 20000 }
      ]
    }
  ]
}
```
*(Catatan: `source_type` bernilai `"receipt"` untuk input gambar atau `"voice"` untuk input audio; `date` boleh string kosong `""` jika tanggal tidak terdeteksi di struk/rekaman dan akan diisi default tanggal hari ini di UI Review Modal.)*

---

## 8. Aksesibilitas & Batasan Free Tier
- **Responsive Mobile-First:** Breakpoint minimum `360px` tanpa horizontal scroll.
- **Readability:** Font size minimum `16px` pada body dan form input untuk keterbacaan di mobile serta mencegah auto-zoom di iOS Safari.
- **Touch Target:** Area sentuh minimum `44px x 44px` untuk tombol dan input.
- **Batasan Free Tier:**
  - **Vercel Hobby:** Request/response body serverless dibatasi maksimal `4.5MB` dan durasi eksekusi function terbatas (sehingga kompresi foto di client & batas upload `4MB` wajib diterapkan).
  - **Neon Free Tier:** Storage maksimal `0.5 GB`, database auto-suspend setelah 5 menit idle (cold wake-up singkat pada request pertama setelah idle).
  - **Gemini API Free Tier:** Tunduk pada batas RPM/RPD dari Google AI Studio.
  - **Single-User Mode:** Belum mendukung akun terpisah untuk multi-user / role management.

---

## 9. Catatan Desain (Taste Guardrails — TBD / Menunggu Konfirmasi)
> Bagian ini berasal dari spesifikasi awal dan statusnya **masih menunggu konfirmasi** sebelum implementasi UI dimulai:
- **No Inter font** — gunakan font Geist atau system font stack.
- **No emoji** di label UI atau chart tooltip.
- **Warna amber** untuk harga/nominal, bukan merah atau hijau (agar mudah dibaca di theme dark maupun light).
- **Grid layout:** desktop 3 kolom, mobile 1 kolom per baris.
