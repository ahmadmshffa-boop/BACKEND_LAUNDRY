# PRD Backend — Teteth Laundry (Teteh OS)

- **Status:** Draft Source of Truth (Menunggu Persetujuan Phase 0)
- **Produk:** Sistem Informasi Manajemen Transaksi & Tracking Status Cucian — Teteth Laundry
- **Tech Stack Backend:** Node.js + Express.js + MySQL 8+ (`mysql2/promise` tanpa ORM)
- **Referensi Frontend:** `laundry/SOT/PRD.md`, `laundry/SOT/IMPLEMENTATION_PLAN.md`, `laundry/src/data/seed.js`, `laundry/src/data/formatters.js`

---

## 1. Product Vision
Menghadirkan layanan backend REST API yang persisten, aman, dan berkinerja tinggi berbasis **Express.js** dan **MySQL (`mysql2/promise`)** untuk menggantikan penyimpanan memori dummy pada aplikasi frontend **Teteh OS (Teteth Laundry)**, sekaligus menerapkan autentikasi nyata, kontrol akses berbasis peran (RBAC), dan integritas data transaksional di sisi server.

---

## 2. Problem Statement
Aplikasi frontend Teteth Laundry saat ini sudah memiliki antarmuka lengkap (Dashboard, Pelanggan, Layanan & Harga, Transaksi, Tracking Cucian, Laporan, Cetak Nota), namun seluruh data masih tersimpan sementara di memori browser (`useState` & `seed.js`). Kondisi tersebut menimbulkan beberapa kendala utama:
1. Data transaksi, pelanggan, dan riwayat status hilang atau kembali ke nilai awal saat browser di-refresh.
2. Login masih berupa simulasi lokal tanpa verifikasi kredensial terenkripsi di database maupun kontrol sesi JWT.
3. Hak akses antara `ADMIN` dan `STAFF` hanya disembunyikan di sisi tampilan (UI), belum ditegakkan oleh middleware otorisasi server.
4. Belum tersedia fitur pengelolaan akun pengguna (`Kelola Akun`) yang persisten di database.
5. Penomoran kode transaksi (`LDR-YYYYMMDD-SEQ`) berisiko duplikat jika diakses dari lebih dari satu perangkat kasir secara bersamaan.

---

## 3. Goals & Non-Goals

### 3.1 Goals
1. Menyediakan persistensi penuh data operasional Teteth Laundry pada database relasional MySQL 8+.
2. Mengamankan akses sistem menggunakan autentikasi JWT (`Bearer Token`), hashing password (`bcryptjs`), serta validasi status akun (`ACTIVE`/`INACTIVE`) di setiap request terproteksi.
3. Menegakkan Role-Based Access Control (`ADMIN` vs `STAFF`) langsung pada layer route/middleware backend.
4. Menyediakan kontrak REST API (`/api/v1/*`) dengan struktur respons JSON yang seragam dan mudah diintegrasikan dengan frontend React + Vite.
5. Menjaga konsistensi bisnis: kalkulasi `total = quantity × unitPrice` di sisi server, estimasi selesai otomatis, riwayat status atomik via transaksi SQL (`COMMIT`/`ROLLBACK`), dan proteksi integritas referensial.

### 3.2 Non-Goals
1. Tidak menggunakan ORM (seperti Prisma, Sequelize, atau TypeORM); seluruh kueri ditulis dengan SQL terparameter (`mysql2/promise`).
2. Tidak mengintegrasikan payment gateway eksternal (Midtrans/Xendit) — metode pembayaran (`Tunai`, `Transfer`, `QRIS`) dicatat sebagai pencatatan kasir internal sesuai scope sistem.
3. Tidak mengintegrasikan WhatsApp Gateway / SMS / Email SMTP eksternal pada fase ini.
4. Tidak mengubah desain visual atau merusak fitur frontend yang telah disetujui.

---

## 4. Target Consumer / Actor

| Aktor | Role Sistem | Hak Akses & Tanggung Jawab |
|---|---|---|
| **Pemilik / Administrator** | `ADMIN` | Akses penuh: Dashboard KPI, CRUD Pelanggan (termasuk hapus bila tanpa transaksi), CRUD Layanan & Harga, Transaksi POS, Pembaruan Status & Pembayaran, Tracking, Laporan Keuangan & Ekspor CSV, Konfigurasi Outlet, serta **Kelola Akun Pengguna**. |
| **Pegawai / Kasir** | `STAFF` | Akses operasional: Dashboard ringkas, CRUD Pelanggan (tanpa akses admin-only manajemen akun/harga/laporan), Transaksi POS, Pembaruan Status Cucian, Pembaruan Pembayaran, Cetak Nota, dan Tracking Internal. Tidak diizinkan mengakses Layanan & Harga, Laporan Keuangan, atau Kelola Akun. |
| **Pelanggan (Publik)** | `PUBLIC` (Tanpa Login) | Hanya dapat mengakses endpoint **Public Tracking Lookup** (`GET /api/v1/tracking/:code`) menggunakan kode nota transaksi untuk melihat progres cucian, estimasi selesai, dan riwayat status tanpa mengekspos data sensitif pelanggan lain (alamat lengkap/catatan internal kasir). |

---

## 5. Database Schema Overview
Seluruh skema mengacu pada [`sot_backend/database/demoData.sql`](../database/demoData.sql) menggunakan engine **InnoDB** (`utf8mb4_unicode_ci`) dan menghindari penggunaan SQL reserved keywords pada nama kolom:

1. **`users`** — Menyimpan akun operasional (`id`, `username`, `full_name`, `email`, `password_hash`, `user_role` [`ADMIN`|`STAFF`], `account_status` [`ACTIVE`|`INACTIVE`], `created_at`, `updated_at`).
2. **`store_settings`** — Konfigurasi profil outlet untuk header struk thermal/A4 (`id`, `setting_key`, `outlet_name`, `outlet_tagline`, `branch_label`, `outlet_address`, `outlet_phone`, `outlet_nib`, `default_note_footer`, `updated_at`).
3. **`customers`** — Data pelanggan (`id`, `customer_name`, `phone_number`, `street_address`, `created_at`, `updated_at`).
4. **`services`** — Katalog layanan & tarif (`id`, `service_name`, `unit_type` [`kg`|`item`], `unit_price`, `duration_hours`, `is_active`, `created_at`, `updated_at`).
5. **`transactions`** — Data pesanan cucian (`id`, `tx_code` UNIQUE, `customer_id` FK, `service_id` FK, `handled_by_user_id` FK, `qty_amount`, `unit_price_snapshot`, `total_amount`, `tx_status`, `payment_status`, `payment_method`, `created_at`, `estimated_at`, `updated_at`).
6. **`transaction_status_histories`** — Audit trail perubahan status (`id`, `transaction_id` FK, `recorded_status`, `status_note`, `updated_by_user_id` FK, `recorded_at`).

---

## 6. Functional Requirements (FR)

| Kode | Modul | Deskripsi Kebutuhan Fungsional | Aktor |
|---|---|---|---|
| **FR-01** | **Health & System Status** | Menyediakan endpoint `GET /api/v1/health` untuk memverifikasi status server API dan konektivitas pool database MySQL (`SELECT 1`). | Public / Monitoring |
| **FR-02** | **Autentikasi & Sesi** | Login menggunakan `username` atau `email` + `password` (verifikasi hash bcryptjs), menolak akun berstatus `INACTIVE`, menerbitkan JWT, serta endpoint `GET /api/v1/auth/me` dan `POST /api/v1/auth/logout`. | `ADMIN`, `STAFF` |
| **FR-03** | **Manajemen Akun (RBAC)** | Khusus `ADMIN`: melihat daftar akun (search nama/email/username, filter role & status, sorting tanggal, pagination, ringkasan total/aktif/nonaktif), tambah akun, detail akun (tanpa `password_hash`), edit profil/role/status, dan aktivasi/nonaktifkan akun dengan proteksi **anti self-disable** serta **anti menonaktifkan admin aktif terakhir**. | `ADMIN` |
| **FR-04** | **Dashboard Operasional** | Menyediakan ringkasan KPI real-time dari database: jumlah transaksi hari ini, total pendapatan berstatus `Lunas`, jumlah cucian sedang diproses (selain `Siap Diambil` & `Selesai/Diserahkan`), jumlah cucian `Siap Diambil`, distribusi status alur kerja, dan daftar transaksi terkini. | `ADMIN`, `STAFF` |
| **FR-05** | **Manajemen Pelanggan** | Pencarian berdasarkan nama/telepon/alamat, tambah pelanggan baru (validasi nama wajib, telepon min. 8 karakter), lihat detail & riwayat transaksi pelanggan, edit data pelanggan, serta hapus pelanggan dengan **proteksi penolakan (409 Conflict)** jika pelanggan masih memiliki riwayat transaksi. | `ADMIN`, `STAFF` *(hapus mengikuti kebijakan/konfirmasi)* |
| **FR-06** | **Manajemen Layanan & Harga** | Khusus `ADMIN` untuk mutasi: daftar layanan (dapat dibaca `STAFF` untuk input transaksi), tambah layanan (`serviceName`, `unit` `kg`/`item`, `price > 0`, `durationHours > 0`, `active`), edit layanan, toggle status aktif/nonaktif, dan hapus layanan dengan **proteksi penolakan (409 Conflict)** bila sudah direferensikan transaksi. | `ADMIN` (CRUD), `STAFF` (Read aktif) |
| **FR-07** | **Transaksi Cucian (POS)** | Membuat transaksi baru secara atomik: validasi pelanggan & layanan aktif, `qty > 0`, generate kode nota unik `LDR-YYYYMMDD-SEQ`, snapshot `unitPrice` saat transaksi dibuat, hitung `total = quantity × unitPrice` di server, hitung `estimatedAt = createdAt + durationHours`, simpan status awal `Menunggu` + entri pertama pada `transaction_status_histories`. Mendukung pembaruan pembayaran (`Belum Bayar`, `DP`, `Lunas` & metode `Tunai`, `Transfer`, `QRIS`). | `ADMIN`, `STAFF` |
| **FR-08** | **Workflow Status & Audit Trail** | Memperbarui status cucian sesuai urutan standar (`Menunggu`, `Dicuci`, `Dikeringkan`, `Disetrika`, `Siap Diambil`, `Selesai/Diserahkan`) dalam transaksi SQL (update `transactions.tx_status` + insert `transaction_status_histories` dengan `status_note` dan `updated_by_user_id`). | `ADMIN`, `STAFF` |
| **FR-09** | **Tracking Cucian (Publik & Internal)** | Pencarian transaksi berdasarkan `tx_code` (case-insensitive). Endpoint publik (`GET /api/v1/tracking/:code`) mengembalikan kode nota, ringkasan layanan, estimasi selesai, status terkini, dan timeline `statusHistory` tanpa mengekspos data pribadi sensitif pelanggan lain. | `PUBLIC`, `ADMIN`, `STAFF` |
| **FR-10** | **Laporan Keuangan, Ekspor & Outlet** | Khusus `ADMIN`: filter transaksi berdasarkan rentang tanggal (`startDate` s.d. `endDate`), ringkasan KPI periode (total pesanan, pendapatan `Lunas`, piutang `Belum Bayar`/`DP`), ekspor data terfilter ke CSV UTF-8 BOM (`text/csv`), serta membaca/memperbarui konfigurasi identitas outlet (`store_settings`). | `ADMIN` |

---

## 7. Non-Functional Requirements (NFR)

1. **Keamanan Query (SQL Injection Prevention):**
   - Seluruh operasi database **wajib** menggunakan parameterized query / prepared statement (`pool.execute(sql, params)`) dari `mysql2/promise`. Dilarang keras melakukan string concatenation atau template literal berisi input user ke dalam query SQL.
2. **Integritas Transaksional (ACID):**
   - Operasi multi-tabel (seperti pembuatan transaksi + histori status awal, perubahan status + penambahan histori, serta pengecekan kondisi race-condition saat menonaktifkan admin terakhir) **wajib** dibungkus dalam transaksi SQL eksplisit (`connection.beginTransaction()`, `commit()`, `rollback()`) dengan `connection.release()` pada blok `finally`.
3. **Autentikasi, Otorisasi & Keamanan Data:**
   - Password wajib di-hash menggunakan `bcryptjs` (salt rounds minimal 10).
   - Field `password_hash` **tidak boleh pernah** dikembalikan dalam response API mana pun.
   - Setiap request terproteksi wajib memverifikasi token JWT dan mengecek langsung ke database bahwa akun masih berstatus `ACTIVE` dan role-nya sesuai (mencegah token lama milik akun nonaktif tetap berlaku).
   - Rate limiting dasar pada endpoint login, proteksi header HTTP (`helmet`), dan konfigurasi `CORS` spesifik terhadap domain frontend.
4. **Format Respons Seragam:**
   - Seluruh endpoint JSON wajib mengikuti *Standard Response Envelope*: `{ success, message, data, meta }` (dengan `meta` opsional untuk pagination/ringkasan).
5. **Penanganan Error Terpusat:**
   - Menggunakan global error-handling middleware dan `AppError` terstruktur sehingga pesan kesalahan bisnis jelas (dalam Bahasa Indonesia) dan stack trace internal tidak bocor di mode `production`.
6. **Kompatibilitas Deployment Serverless & Konvensional:**
   - Arsitektur Express app dipisah dari server listener (`app.js` vs `server.js`) agar siap dijalankan baik secara lokal maupun di lingkungan serverless seperti Vercel Functions dengan koneksi MySQL eksternal (pooling terkontrol).
