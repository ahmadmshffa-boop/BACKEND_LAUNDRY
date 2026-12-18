# `agent.md` — Kontrak Kerja Agent Backend (Teteth Laundry / Teteh OS)

Dokumen ini adalah kontrak kerja wajib bagi setiap AI coding agent atau engineer yang membangun, memodifikasi, maupun menguji layanan backend **Teteth Laundry (Teteh OS)**.

---

## 1. Project Identity
- **Nama Sistem:** Backend REST API — Sistem Informasi Manajemen Transaksi & Tracking Status Cucian Teteth Laundry (`Teteh OS`).
- **Direktori Backend:** `backend/` (di root workspace, berdampingan dengan `laundry/` dan `sot_backend/`).
- **Direktori Frontend:** `laundry/` (React + Vite).
- **Tech Stack Baku:**
  - Runtime: Node.js
  - Framework: Express.js
  - Driver Database: `mysql2/promise` (MySQL 8.0+) — **Native SQL murni tanpa ORM**
  - Autentikasi & Keamanan: `jsonwebtoken`, `bcryptjs`, `cors`, `helmet`, `dotenv`
  - Deployment Target: Node server lokal & Serverless (`backend/api/index.js` untuk Vercel)

---

## 2. Urutan Prioritas Source of Truth (SOT)

Jika terjadi perbedaan antara asumsi kode dengan dokumen SOT, **hierarki kebenaran yang menang adalah:**
1. `sot_backend/database/demoData.sql` *(Skema tabel, nama kolom, tipe data, enum, constraint FK, dan data seed)*
2. `sot_backend/docs/API_SPECH.md` *(Kontrak URL endpoint, method, status code, envelope JSON, dan payload)*
3. `sot_backend/docs/prd.md` *(Aturan bisnis, actor/RBAC, FR-01 s.d. FR-10, dan NFR)*
4. `sot_backend/docs/implementation_plan.md` *(Arsitektur folder modular dan batasan phase-gated)*
5. Referensi Frontend (`laundry/SOT/PRD.md`, `laundry/src/data/seed.js`, `laundry/src/data/formatters.js`, `laundry/src/App.jsx`, `laundry/src/components/ReceiptModal.jsx`)

> **Catatan:** Perubahan pada skema database, kontrak endpoint, atau ruang lingkup fitur di luar dokumen SOT wajib mendapatkan persetujuan eksplisit dari pengguna sebelum diimplementasikan.

---

## 3. Aturan Wajib (Mandatory Engineering Rules)

1. **Pemisahan Layer secara Ketat (Layered Architecture):**
   - `routes/` → Hanya memetakan path HTTP dan menyematkan middleware (`authMiddleware`, `roleMiddleware`, validator).
   - `controllers/` → Hanya mengekstrak `req.params`, `req.query`, `req.body`, memanggil `service`, dan mengembalikan response melalui `utils/response.js`. **Dilarang menulis logika bisnis atau query SQL di controller.**
   - `services/` → Menjalankan aturan bisnis (kalkulasi `total = quantity × unitPrice`, estimasi selesai, validasi konflik last-admin/self-disable, koordinasi `withTransaction`). **Dilarang mengakses objek `req`/`res` Express dan dilarang menulis SQL mentah di service.**
   - `repositories/` → Satu-satunya layer yang berkomunikasi dengan `mysql2/promise` (`pool.execute` / `conn.execute`) dan memetakan baris database `snake_case` menjadi objek domain bersih.
2. **Parameterized SQL Queries (`?`):**
   - Seluruh query wajib memakai prepared statement / parameterized placeholders (`pool.execute(sql, params)` atau `conn.execute(sql, params)`).
   - Untuk sorting/filtering dinamis (seperti `sortBy`, `sortOrder`, `LIMIT/OFFSET`), gunakan **whitelist mapping eksplisit** dan angka integer tervalidasi—jangan pernah memasukkan nilai mentah dari `req.query` ke string SQL.
3. **Transaksi SQL Atomik (`BEGIN` / `COMMIT` / `ROLLBACK`):**
   - Wajib menggunakan `withTransaction` untuk:
     - Pembuatan transaksi (`INSERT transactions` + `INSERT transaction_status_histories`).
     - Pembaruan status cucian (`UPDATE transactions` + `INSERT transaction_status_histories`).
     - Penonaktifan/perubahan role akun Admin (cek jumlah admin aktif dengan `FOR UPDATE` agar tidak menonaktifkan admin terakhir).
   - Wajib melepaskan koneksi (`connection.release()`) di blok `finally`.
4. **Standard Response Envelope & Error Handling:**
   - Seluruh endpoint JSON wajib memakai helper `sendSuccess` / `sendError` dengan format `{ success, message, data, meta }`.
   - Gunakan `AppError` untuk kesalahan terstruktur dan teruskan via `next(err)` ke global `errorHandler`.
5. **Keamanan & Privasi Data:**
   - Password wajib di-hash dengan `bcryptjs` (cost factor minimal 10).
   - Field `password_hash` tidak boleh pernah keluar dalam payload JSON response mana pun.
   - `authMiddleware` wajib memverifikasi token JWT **dan** memeriksa ke database bahwa user masih ada dan `account_status === 'ACTIVE'`.
   - Semua proteksi role (`ADMIN` vs `STAFF`) wajib ditegakkan di backend middleware, bukan hanya di UI frontend.
6. **Phase-Gated Workflow:**
   - Kerjakan tepat **1 phase** sesuai `sot_backend/docs/implementation_plan.md`.
   - Setelah menyelesaikan 1 phase, lakukan verifikasi teknis nyata (syntax check, test endpoint/curl, check response), laporkan hasil secara jujur, lalu **BERHENTI dan tunggu persetujuan user** sebelum melanjutkan ke phase berikutnya.

---

## 4. Larangan Keras (Hard Prohibitions)

1. **DILARANG menggunakan ORM atau Query Builder** (`prisma`, `@prisma/client`, `sequelize`, `typeorm`, `knex`, `drizzle-orm`, dll.). Hanya `mysql2/promise` yang diizinkan.
2. **DILARANG melakukan string concatenation atau template interpolation input user ke dalam SQL**, contoh terlarang: `` `SELECT * FROM users WHERE email = '${email}'` ``.
3. **DILARANG mengembalikan `password` atau `password_hash`** di endpoint login, daftar akun, detail akun, atau error log.
4. **DILARANG mengeksekusi kode phase berikutnya** sebelum user menyetujui laporan phase yang sedang berjalan.
5. **DILARANG menyimpan kredensial sensitif** (`DB_PASSWORD`, `JWT_SECRET`) langsung di dalam source code atau meng-commit file `.env` ke Git.
6. **DILARANG mengubah/menghapus fitur frontend yang sudah bekerja** saat tahap integrasi; perubahan frontend harus bersifat aditif dan selaras dengan `laundry/SOT/UI-GUIDELINE.md`.
7. **DILARANG mengklaim endpoint atau pengujian berhasil** tanpa benar-benar menjalankannya dan memeriksa output aktualnya.
