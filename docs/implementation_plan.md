# Implementation Plan Backend — Teteth Laundry (Teteh OS)

- **Status:** Draft Source of Truth (Menunggu Persetujuan Phase 0)
- **Tech Stack:** Node.js (ESM/CommonJS konsisten) + Express.js + `mysql2/promise` (Tanpa ORM) + `jsonwebtoken` + `bcryptjs` + `dotenv` + `cors` + `helmet`
- **Landasan:** `sot_backend/docs/prd.md`, `sot_backend/docs/API_SPECH.md`, `sot_backend/database/demoData.sql`

---

## 1. Arsitektur Folder Modular Backend

Direktori backend akan diletakkan di folder `backend/` pada root workspace (berdampingan dengan `laundry/` dan `sot_backend/`), sehingga tetap terpisah rapi dari kode frontend React + Vite.

```text
LAUNDRY TETEH/
├── laundry/                        # Frontend React + Vite (Existing)
├── sot_backend/                    # Source of Truth Backend
│   ├── agent.md
│   ├── database/
│   │   └── demoData.sql
│   └── docs/
│       ├── prd.md
│       ├── implementation_plan.md
│       └── API_SPECH.md
└── backend/                        # Aplikasi Express.js (Dibangun bertahap mulai Phase 1)
    ├── api/
    │   └── index.js                # Entry point serverless Vercel Functions
    ├── scripts/
    │   └── seed.js                 # Script inisialisasi schema & password hash bcryptjs asli
    ├── src/
    │   ├── config/
    │   │   ├── db.js               # Pool koneksi mysql2/promise & helper transaction
    │   │   └── env.js              # Validasi & pembacaan environment variables
    │   ├── middleware/
    │   │   ├── authMiddleware.js   # Verifikasi JWT + cek akun ACTIVE di MySQL
    │   │   ├── roleMiddleware.js   # Pembatasan akses role (ADMIN / STAFF)
    │   │   ├── errorHandler.js     # Global error handler & 404 handler
    │   │   └── validate.js         # Helper validasi request payload/query
    │   ├── repositories/           # Layer akses SQL murni (parameterized queries)
    │   │   ├── userRepository.js
    │   │   ├── customerRepository.js
    │   │   ├── serviceRepository.js
    │   │   ├── transactionRepository.js
    │   │   ├── reportRepository.js
    │   │   └── settingRepository.js
    │   ├── services/               # Layer logika bisnis, perhitungan, & transaksi SQL
    │   │   ├── authService.js
    │   │   ├── accountService.js
    │   │   ├── customerService.js
    │   │   ├── serviceCatalogService.js
    │   │   ├── transactionService.js
    │   │   ├── dashboardService.js
    │   │   └── reportService.js
    │   ├── controllers/            # Layer HTTP request/response adapter
    │   │   ├── healthController.js
    │   │   ├── authController.js
    │   │   ├── accountController.js
    │   │   ├── dashboardController.js
    │   │   ├── customerController.js
    │   │   ├── serviceController.js
    │   │   ├── transactionController.js
    │   │   ├── trackingController.js
    │   │   └── reportController.js
    │   ├── routes/                 # Definisi endpoint /api/v1/*
    │   │   ├── index.js
    │   │   ├── healthRoutes.js
    │   │   ├── authRoutes.js
    │   │   ├── accountRoutes.js
    │   │   ├── dashboardRoutes.js
    │   │   ├── customerRoutes.js
    │   │   ├── serviceRoutes.js
    │   │   ├── transactionRoutes.js
    │   │   ├── trackingRoutes.js
    │   │   └── reportRoutes.js
    │   ├── utils/
    │   │   ├── AppError.js         # Custom operational error class
    │   │   ├── response.js         # Standard envelope helper (success/error/meta)
    │   │   ├── txCodeGenerator.js  # Generator kode LDR-YYYYMMDD-SEQ aman konkurensi
    │   │   └── csvExporter.js      # Generator CSV UTF-8 BOM selaras formatters.js
    │   └── app.js                  # Setup Express, CORS, Helmet, JSON parser, routes
    ├── .env.example
    ├── .gitignore
    ├── package.json
    └── server.js                   # Runner lokal (app.listen)
```

---

## 2. Alur Eksekusi Phase-Gated

Setiap phase **wajib berhenti di Phase Gate** untuk verifikasi dan persetujuan pengguna sebelum melanjutkan ke phase berikutnya.

### Phase 0 — Source of Truth (SOT) & Schema Approval *(Saat Ini)*
- **Deliverables:** `sot_backend/database/demoData.sql`, `sot_backend/docs/prd.md`, `sot_backend/docs/implementation_plan.md`, `sot_backend/docs/API_SPECH.md`, `sot_backend/agent.md`, `laundry/EXECUTION_PROMPT_BACKEND_PHASE_1.md`.
- **Gate:** Menunggu konfirmasi & persetujuan user atas seluruh dokumen SOT sebelum menulis kode aplikasi di `backend/`.

### Phase 1 — Foundation, Database Pool & Health Check
- **Tujuan:** Membangun fondasi proyek Express.js, konfigurasi environment, pool koneksi `mysql2/promise`, helper response/error standar, dan endpoint pengecekan kesehatan sistem.
- **Ruang Lingkup:**
  - Inisialisasi `backend/package.json`, `.env.example`, `.gitignore`.
  - Setup `src/config/env.js` & `src/config/db.js` (dengan `mysql2/promise` connection pool + helper `withTransaction`).
  - Setup `src/utils/AppError.js`, `src/utils/response.js`.
  - Setup `src/middleware/errorHandler.js` (notFoundHandler & errorHandler).
  - Setup `src/app.js`, `server.js`, dan `api/index.js`.
  - Endpoint `GET /api/v1/health` (menguji ping `SELECT 1` ke MySQL).
  - Script `scripts/seed.js` atau panduan impor `demoData.sql`.
- **Verifikasi Gate:** `GET /api/v1/health` mengembalikan `200 OK` dengan status database `connected` (atau verifikasi terstruktur saat env DB tersedia).

### Phase 2 — Autentikasi, RBAC Middleware & Dashboard Summary
- **Tujuan:** Mengaktifkan sistem login nyata, proteksi JWT + pengecekan status aktif user di DB, kontrol role `ADMIN`/`STAFF`, serta endpoint KPI Dashboard.
- **Ruang Lingkup:**
  - `userRepository.js` (lookup by username/email, lookup by id).
  - `authService.js` & `authController.js`: `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`.
  - `authMiddleware.js` (verifikasi Bearer JWT + query user memastikan `account_status === 'ACTIVE'`).
  - `roleMiddleware.js` (`requireRole('ADMIN')`, `requireRole('ADMIN', 'STAFF')`).
  - `dashboardService.js` & `dashboardController.js`: `GET /api/v1/dashboard/summary` (todayCount, revenuePaid, activeCount, readyCount, workflowBreakdown, recentTransactions).
  - Update `scripts/seed.js` agar password default `laundry123` di-hash valid menggunakan `bcryptjs`.
- **Verifikasi Gate:** Login admin & pegawai menghasilkan JWT valid, akun `INACTIVE` ditolak `403`, token tanpa otorisasi ditolak `401`, dashboard KPI cocok dengan data `demoData.sql`.

### Phase 3 — Master Data: Kelola Akun, Pelanggan & Layanan
- **Tujuan:** Menyediakan endpoint CRUD lengkap untuk manajemen akun (Admin-only), pelanggan, dan katalog layanan beserta seluruh guard keamanan & integritasnya.
- **Ruang Lingkup:**
  - **Kelola Akun (`/api/v1/admin/accounts`):**
    - `GET /admin/accounts` (search nama/email/username, filter role/status, sorting `created_at`, pagination, summary counts).
    - `POST /admin/accounts`, `GET /admin/accounts/:id`, `PUT /admin/accounts/:id`, `PATCH /admin/accounts/:id/status`.
    - Proteksi: anti self-disable, anti menonaktifkan admin aktif terakhir (dengan lock/transaction SQL), email & username unik, password tidak pernah dikembalikan.
  - **Pelanggan (`/api/v1/customers`):**
    - List + search, detail + riwayat transaksi pelanggan, create, update, delete (409 Conflict jika masih punya transaksi).
  - **Layanan (`/api/v1/services`):**
    - List + filter aktif, create (Admin), update (Admin), toggle active `PATCH /services/:id/status` (Admin), delete (Admin, 409 Conflict jika masih dipakai transaksi).
- **Verifikasi Gate:** Seluruh skenario keamanan akun (`STAFF` ditolak `403`, self-disable ditolak `400/409`, last admin ditolak, email duplikat `409`) serta guard delete pelanggan/layanan lolos uji.

### Phase 4 — Transaksi POS, Workflow Status & Tracking Publik/Internal
- **Tujuan:** Mengimplementasikan alur inti transaksi laundry secara atomik dengan MySQL transaction, kalkulasi server-side, audit trail status, dan tracking publik.
- **Ruang Lingkup:**
  - **Transaksi (`/api/v1/transactions`):**
    - List dengan search (`tx_code`, nama pelanggan, nama layanan, status) + filter `status` + pagination.
    - Detail transaksi lengkap (join customer, service, user, dan array `statusHistory`).
    - Create transaksi: validasi layanan aktif & `quantity > 0`, generate `tx_code` unik dalam transaksi SQL, kalkulasi `total = quantity * unitPrice`, hitung `estimatedAt`, insert ke `transactions` + insert entri awal `Menunggu` ke `transaction_status_histories`.
    - Update status cucian (`PATCH /api/v1/transactions/:id/status`): validasi enum status, update `transactions.tx_status` + insert histori baru ke `transaction_status_histories` dalam 1 transaksi SQL.
    - Update pembayaran (`PATCH /api/v1/transactions/:id/payment`): update `payment_status` & `payment_method`.
  - **Tracking (`/api/v1/tracking/:code`):**
    - Endpoint publik (tanpa auth) untuk pelanggan mengecek kode nota (mengembalikan data yang aman untuk publik tanpa mengekspos alamat/catatan privat internal) + detail status timeline.
- **Verifikasi Gate:** Pembuatan nota baru dan perubahan status bersifat atomik (rollback jika gagal), total dihitung di server, tracking publik berjalan dengan kode valid & mengembalikan `404` jika tidak ditemukan.

### Phase 5 — Laporan Keuangan, Ekspor CSV & Pengaturan Outlet
- **Tujuan:** Menyediakan endpoint laporan periode tanggal, ekspor CSV server-side, dan pembacaan/pembaruan identitas outlet untuk struk.
- **Ruang Lingkup:**
  - `GET /api/v1/reports/transactions` (Admin-only): filter `startDate` & `endDate`, ringkasan KPI periode (`totalCount`, `paidRevenue`, `unpaidReceivable`), dan daftar transaksi terfilter.
  - `GET /api/v1/reports/transactions/export` (Admin-only): menghasilkan file CSV UTF-8 BOM (`Content-Type: text/csv; charset=utf-8`).
  - `GET /api/v1/settings/store` (Auth) & `PUT /api/v1/settings/store` (Admin-only).
- **Verifikasi Gate:** Filter tanggal akurat, CSV dapat dibuka rapi di Excel, endpoint laporan memblokir role `STAFF` dengan `403 Forbidden`.

### Phase 6 — Integrasi Frontend React + Vite, Pengujian Menyeluruh & Persiapan Deployment
- **Tujuan:** Menghubungkan frontend `laundry/` dengan REST API `backend/`, membuat halaman Kelola Akun di frontend, dan menguji end-to-end.
- **Ruang Lingkup:**
  - Integrasi API client pada `laundry/src/services/api.js`.
  - Penambahan komponen Kelola Akun (`AccountPage`, `AccountTable`, `AccountFormModal`, `AccountDetailModal`, `AccountStatusBadge`, `ConfirmDialog`).
  - Penggantian state dummy dengan fetch API + penanganan loading, empty, error state.
  - Uji seluruh 15 skenario fungsional & keamanan + uji build production (`npm run build`).
  - Verifikasi kesiapan Vercel serverless (`backend/api/index.js`, `vercel.json`, CORS production).
- **Verifikasi Gate:** Seluruh alur end-to-end berjalan dengan data persisten di MySQL dan zero error pada build frontend maupun backend.
