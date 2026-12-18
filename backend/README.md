# Teteth Laundry (Teteh OS) — Backend REST API

Backend REST API untuk **Sistem Informasi Manajemen Transaksi dan Tracking Status Cucian pada Teteth Laundry**, dibangun dengan **Node.js + Express.js + `mysql2/promise`** (tanpa ORM) sesuai Source of Truth di `sot_backend/`.

---

## 1. Persyaratan Sistem

- **Node.js** `>= 20.0.0`
- **MySQL** `>= 8.0` (Engine InnoDB, `utf8mb4_unicode_ci`)

---

## 2. Instalasi & Menjalankan Secara Lokal

1. Masuk ke direktori `backend/`:
   ```bash
   cd backend
   npm install
   ```
2. Salin `.env.example` menjadi `.env` dan sesuaikan kredensial MySQL serta `JWT_SECRET`:
   ```bash
   cp .env.example .env
   ```
3. Inisialisasi skema tabel & data seed (menggunakan `database/demoData.sql` serta menghasilkan hash `bcryptjs` asli untuk akun default `admin` dan `pegawai` dengan password `laundry123`):
   ```bash
   npm run seed
   ```
4. Jalankan server development / production:
   ```bash
   npm run dev
   # atau
   npm start
   ```
5. Jalankan pengujian otomatis:
   ```bash
   npm test
   ```

---

## 3. Konfigurasi Environment Variables

| Variabel | Keterangan | Contoh |
|---|---|---|
| `NODE_ENV` | Mode aplikasi (`development` / `production` / `test`) | `development` |
| `PORT` | Port HTTP server lokal | `5000` |
| `DB_HOST` | Host server MySQL | `127.0.0.1` |
| `DB_PORT` | Port MySQL | `3306` |
| `DB_USER` | Username MySQL | `root` |
| `DB_PASSWORD` | Password MySQL | *(kosong/secret)* |
| `DB_NAME` | Nama database | `teteh_laundry` |
| `DB_SSL` | Aktifkan TLS/SSL (`true` untuk cloud MySQL eksternal) | `false` |
| `DB_CONNECTION_LIMIT` | Batas koneksi pool (`5` disarankan di serverless) | `10` |
| `JWT_SECRET` | Secret penandatangan JWT (min. 32 karakter di production) | *(random 32+ char)* |
| `JWT_EXPIRES_IN` | Masa berlaku token JWT | `8h` |
| `CORS_ORIGIN` | Origin frontend yang diizinkan (pisahkan koma jika > 1) | `http://localhost:5173` |
| `FONNTE_ENABLED` | Aktifkan/nonaktifkan pengiriman WA Fonnte (`true`/`false`) | `true` |
| `FONNTE_API_URL` | Endpoint REST API Fonnte | `https://api.fonnte.com/send` |
| `FONNTE_TOKEN` | Token device API Fonnte | *(token Fonnte Anda)* |

---

## 4. Ringkasan Endpoint API (`/api/v1`)

- **Health:** `GET /api/v1/health` *(Public)*
- **Auth:** `POST /api/v1/auth/login` *(Public)*, `GET /api/v1/auth/me` *(Auth)*, `POST /api/v1/auth/logout` *(Auth)*
- **Kelola Akun (`ADMIN`):** `GET /api/v1/admin/accounts`, `POST /api/v1/admin/accounts`, `GET /api/v1/admin/accounts/:id`, `PUT /api/v1/admin/accounts/:id`, `PATCH /api/v1/admin/accounts/:id/status`
- **Dashboard (`ADMIN`, `STAFF`):** `GET /api/v1/dashboard/summary`
- **Pelanggan (`ADMIN`, `STAFF`):** `GET /api/v1/customers`, `GET /api/v1/customers/:id`, `POST /api/v1/customers`, `PUT /api/v1/customers/:id`, `DELETE /api/v1/customers/:id`
- **Layanan:** `GET /api/v1/services` *(`ADMIN`, `STAFF`)*, `POST / PUT / PATCH :id/status / DELETE` *(`ADMIN`)*
- **Transaksi (`ADMIN`, `STAFF`):** `GET /api/v1/transactions`, `GET /api/v1/transactions/:id`, `POST /api/v1/transactions`, `PATCH /api/v1/transactions/:id/status`, `PATCH /api/v1/transactions/:id/payment`
- **Tracking Publik:** `GET /api/v1/tracking/:code` *(Public)*
- **Laporan (`ADMIN`):** `GET /api/v1/reports/transactions`, `GET /api/v1/reports/transactions/export`
- **Pengaturan Outlet:** `GET /api/v1/settings/store` *(`ADMIN`, `STAFF`)*, `PUT /api/v1/settings/store` *(`ADMIN`)*
- **Notifikasi WhatsApp (Fonnte):** `POST /api/v1/notifications/whatsapp` *(`ADMIN`, `STAFF`)* — serta pengiriman otomatis saat buat transaksi & update status cucian

---

## 5. Catatan Deployment Vercel

- Entry point serverless berada di `api/index.js` dengan routing pada `vercel.json`.
- Gunakan database MySQL eksternal dengan TLS (`DB_SSL=true`) dan `DB_CONNECTION_LIMIT=5`.
- Set seluruh environment variables pada dashboard Vercel (`NODE_ENV=production`, `JWT_SECRET`, `DB_*`, `CORS_ORIGIN=https://<domain-frontend>.vercel.app`).
- Jangan menyimpan kredensial atau file `.env` di repository GitHub.
