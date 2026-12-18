# Spesifikasi REST API (`API_SPECH.md`) — Teteth Laundry (Teteh OS)

- **Base URL (Local Development):** `http://localhost:5000/api/v1`
- **Base URL (Production):** `https://<domain-backend>.vercel.app/api/v1`
- **Format Pertukaran Data:** `application/json; charset=utf-8` (kecuali endpoint ekspor CSV)
- **Autentikasi:** JWT Bearer Token (`Authorization: Bearer <accessToken>`)

---

## 1. Standard Response Envelope

Seluruh endpoint REST API (kecuali download CSV) **wajib** mengembalikan struktur JSON seragam berikut:

### 1.1 Response Sukses
```json
{
  "success": true,
  "message": "Pesan ringkas hasil operasi",
  "data": {},
  "meta": null
}
```
> **Catatan:** Properti `meta` dapat berupa objek pagination/summary (misalnya pada daftar akun atau laporan) atau `null`/di-omit jika tidak diperlukan.

### 1.2 Response Error
```json
{
  "success": false,
  "message": "Deskripsi kesalahan dalam Bahasa Indonesia",
  "data": null,
  "meta": {
    "code": "VALIDATION_ERROR",
    "errors": [
      {
        "field": "email",
        "message": "Format email tidak valid"
      }
    ]
  }
}
```

---

## 2. Daftar HTTP Status Codes

| Status Code | Arti | Kapan Digunakan |
|---|---|---|
| `200 OK` | Berhasil | Operasi `GET`, `PUT`, `PATCH`, `DELETE`, atau `POST /auth/login` berhasil. |
| `201 Created` | Data Dibuat | Berhasil membuat resource baru (`POST /admin/accounts`, `/customers`, `/services`, `/transactions`). |
| `400 Bad Request` | Request Tidak Valid | Format JSON rusak, parameter query invalid, atau payload tidak lengkap. |
| `401 Unauthorized` | Belum Terautentikasi | Token JWT tidak ada, kedaluwarsa, tidak valid, atau kredensial login salah. |
| `403 Forbidden` | Akses Ditolak | Role tidak memiliki izin (misal `STAFF` mengakses `/admin/*` atau `/reports/*`) atau akun berstatus `INACTIVE`. |
| `404 Not Found` | Data Tidak Ditemukan | ID atau kode transaksi (`LDR-...`) tidak ditemukan di database. |
| `409 Conflict` | Konflik Integritas | Email/username duplikat, menghapus pelanggan/layanan yang masih memiliki transaksi, atau menonaktifkan admin sendiri/terakhir. |
| `422 Unprocessable Entity` | Gagal Validasi Bisnis | Input valid secara tipe namun melanggar aturan bisnis (kuantitas `<= 0`, harga negatif, status enum di luar daftar). |
| `500 Internal Server Error` | Kesalahan Server | Error tak terduga atau kegagalan koneksi database. |

---

## 3. Health Check

### `GET /api/v1/health`
- **Akses:** Public
- **Fungsi:** Mengecek kesiapan server Express dan koneksi pool MySQL (`SELECT 1`).

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Layanan API Teteth Laundry berjalan normal",
  "data": {
    "status": "UP",
    "service": "teteh-laundry-api",
    "database": "connected",
    "timestamp": "2026-12-04T06:45:00.000Z"
  },
  "meta": null
}
```

---

## 4. Autentikasi & Sesi (`/auth`)

### 4.1 `POST /api/v1/auth/login`
- **Akses:** Public
- **Fungsi:** Login menggunakan `identifier` (bisa `username` atau `email`) dan `password`. Akun dengan `account_status = 'INACTIVE'` **ditolak (`403 Forbidden`)**.

**Request Body:**
```json
{
  "identifier": "admin",
  "password": "laundry123"
}
```
*(Catatan: field `username` atau `email` sebagai alias `identifier` dapat diterima oleh validator bila dikirim dari form login lama.)*

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Login berhasil",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expiresIn": "8h",
    "user": {
      "id": 1,
      "username": "admin",
      "name": "Admin FreshFold",
      "email": "admin@tetehlaundry.local",
      "role": "ADMIN",
      "status": "ACTIVE"
    }
  },
  "meta": null
}
```

**Response `403 Forbidden` (Jika Akun Nonaktif):**
```json
{
  "success": false,
  "message": "Akun Anda berstatus nonaktif. Silakan hubungi Administrator.",
  "data": null,
  "meta": {
    "code": "ACCOUNT_INACTIVE"
  }
}
```

### 4.2 `GET /api/v1/auth/me`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Mengambil profil user yang sedang login berdasarkan token JWT dan status terbaru di database.

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Data profil pengguna berhasil dimuat",
  "data": {
    "id": 2,
    "username": "pegawai",
    "name": "Staf Operasional",
    "email": "pegawai@tetehlaundry.local",
    "role": "STAFF",
    "status": "ACTIVE"
  },
  "meta": null
}
```

### 4.3 `POST /api/v1/auth/logout`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Mencatat akhir sesi di sisi server (client wajib menghapus token dari storage).

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Berhasil keluar dari sesi aplikasi",
  "data": null,
  "meta": null
}
```

---

## 5. Kelola Akun Pengguna (`/admin/accounts`) — Khusus `ADMIN`

> **Aturan Keamanan:** Seluruh endpoint di grup ini dilindungi `authMiddleware` + `roleMiddleware('ADMIN')`. Nilai `password_hash` **tidak boleh pernah** disertakan dalam response.

### 5.1 `GET /api/v1/admin/accounts`
- **Query Parameters:**
  - `search` *(opsional)*: Cari berdasarkan `full_name`, `email`, atau `username`.
  - `role` *(opsional)*: `ALL` | `ADMIN` | `STAFF`
  - `status` *(opsional)*: `ALL` | `ACTIVE` | `INACTIVE`
  - `sortBy` *(opsional)*: `createdAt` (default)
  - `sortOrder` *(opsional)*: `desc` (default) | `asc`
  - `page` *(opsional, default `1`)*, `limit` *(opsional, default `10`, max `50`)*

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Daftar akun berhasil diambil",
  "data": [
    {
      "id": 1,
      "username": "admin",
      "name": "Admin FreshFold",
      "email": "admin@tetehlaundry.local",
      "role": "ADMIN",
      "status": "ACTIVE",
      "createdAt": "2026-10-11T02:00:00.000Z",
      "updatedAt": "2026-10-11T02:00:00.000Z"
    },
    {
      "id": 2,
      "username": "pegawai",
      "name": "Staf Operasional",
      "email": "pegawai@tetehlaundry.local",
      "role": "STAFF",
      "status": "ACTIVE",
      "createdAt": "2026-10-11T02:00:00.000Z",
      "updatedAt": "2026-10-11T02:00:00.000Z"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 10,
      "totalItems": 2,
      "totalPages": 1
    },
    "summary": {
      "totalAccounts": 2,
      "activeAccounts": 2,
      "inactiveAccounts": 0
    }
  }
}
```

### 5.2 `POST /api/v1/admin/accounts`
- **Fungsi:** Menambahkan akun baru. `password` dan `confirmPassword` wajib cocok serta memenuhi panjang minimal keamanan (min. 6 atau 8 karakter; wajib didokumentasikan konsisten). `role` hanya menerima `ADMIN` atau `STAFF`.

**Request Body:**
```json
{
  "name": "Siti Kasir Shift 2",
  "username": "siti.kasir",
  "email": "siti.kasir@tetehlaundry.local",
  "password": "PasswordAman123",
  "confirmPassword": "PasswordAman123",
  "role": "STAFF",
  "status": "ACTIVE"
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Akun berhasil ditambahkan",
  "data": {
    "id": 3,
    "username": "siti.kasir",
    "name": "Siti Kasir Shift 2",
    "email": "siti.kasir@tetehlaundry.local",
    "role": "STAFF",
    "status": "ACTIVE",
    "createdAt": "2026-12-04T06:50:00.000Z",
    "updatedAt": "2026-12-04T06:50:00.000Z"
  },
  "meta": null
}
```

### 5.3 `GET /api/v1/admin/accounts/:id`
- **Fungsi:** Mengambil detail satu akun (tanpa password/hash).

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Detail akun berhasil diambil",
  "data": {
    "id": 2,
    "username": "pegawai",
    "name": "Staf Operasional",
    "email": "pegawai@tetehlaundry.local",
    "role": "STAFF",
    "status": "ACTIVE",
    "createdAt": "2026-10-11T02:00:00.000Z",
    "updatedAt": "2026-10-11T02:00:00.000Z"
  },
  "meta": null
}
```

### 5.4 `PUT /api/v1/admin/accounts/:id`
- **Fungsi:** Mengubah `name`, `email`, `role`, dan `status`. Password **tidak dapat diubah** lewat endpoint ini. Email tetap harus unik. Perubahan role/status melindungi agar admin tidak menurunkan/menonaktifkan dirinya sendiri atau admin aktif terakhir.

**Request Body:**
```json
{
  "name": "Siti Rahma (Kasir)",
  "email": "siti.rahma@tetehlaundry.local",
  "role": "STAFF",
  "status": "ACTIVE"
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Data akun berhasil diperbarui",
  "data": {
    "id": 3,
    "username": "siti.kasir",
    "name": "Siti Rahma (Kasir)",
    "email": "siti.rahma@tetehlaundry.local",
    "role": "STAFF",
    "status": "ACTIVE",
    "createdAt": "2026-12-04T06:50:00.000Z",
    "updatedAt": "2026-12-04T06:55:00.000Z"
  },
  "meta": null
}
```

### 5.5 `PATCH /api/v1/admin/accounts/:id/status`
- **Fungsi:** Mengaktifkan (`ACTIVE`) atau menonaktifkan (`INACTIVE`) akun.
- **Proteksi Wajib:**
  - Tolak `409 Conflict` jika `Number(id) === req.user.id` saat mencoba set `INACTIVE` ("Admin tidak dapat menonaktifkan akun dirinya sendiri").
  - Tolak `409 Conflict` jika target adalah satu-satunya `ADMIN` berstatus `ACTIVE` yang tersisa ("Sistem tidak dapat menonaktifkan admin terakhir yang masih aktif").

**Request Body:**
```json
{
  "status": "INACTIVE"
}
```

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Akun berhasil dinonaktifkan",
  "data": {
    "id": 3,
    "username": "siti.kasir",
    "name": "Siti Rahma (Kasir)",
    "email": "siti.rahma@tetehlaundry.local",
    "role": "STAFF",
    "status": "INACTIVE",
    "updatedAt": "2026-12-04T07:00:00.000Z"
  },
  "meta": null
}
```

---

## 6. Dashboard Summary (`/dashboard`)

### `GET /api/v1/dashboard/summary`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Mengembalikan KPI dashboard yang identik dengan perhitungan di `laundry/src/App.jsx`:
  - `todayTransactionsCount`
  - `revenuePaid` (khusus `payment_status = 'Lunas'`)
  - `activeCount` (`tx_status NOT IN ('Siap Diambil', 'Selesai/Diserahkan')`)
  - `readyCount` (`tx_status = 'Siap Diambil'`)
  - `workflowBreakdown` (jumlah per 6 status cucian)
  - `recentTransactions` (5 transaksi terbaru)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Ringkasan dashboard berhasil dimuat",
  "data": {
    "kpis": {
      "todayTransactionsCount": 3,
      "revenuePaid": 120000,
      "activeCount": 3,
      "readyCount": 1
    },
    "workflowBreakdown": [
      { "status": "Menunggu", "count": 1 },
      { "status": "Dicuci", "count": 1 },
      { "status": "Dikeringkan", "count": 0 },
      { "status": "Disetrika", "count": 1 },
      { "status": "Siap Diambil", "count": 1 },
      { "status": "Selesai/Diserahkan", "count": 1 }
    ],
    "recentTransactions": [
      {
        "id": 1,
        "code": "LDR-20261011-001",
        "customerId": 1,
        "customerName": "Nadia Putri",
        "serviceId": 2,
        "serviceName": "Cuci Setrika",
        "quantity": 4.5,
        "unit": "kg",
        "total": 45000,
        "status": "Disetrika",
        "paymentStatus": "Lunas",
        "createdAt": "2026-10-11T02:00:00.000Z"
      }
    ]
  },
  "meta": null
}
```

---

## 7. Manajemen Pelanggan (`/customers`)

### 7.1 `GET /api/v1/customers`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Query Parameters:** `search` (cari nama/telepon/alamat), `page`, `limit`

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Daftar pelanggan berhasil diambil",
  "data": [
    {
      "id": 1,
      "name": "Nadia Putri",
      "phone": "081298761234",
      "address": "Jl. Melati No. 18, Jakarta Selatan",
      "transactionCount": 1,
      "totalSpent": 45000,
      "createdAt": "2026-10-11T02:00:00.000Z"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 5,
      "totalPages": 1
    }
  }
}
```

### 7.2 `GET /api/v1/customers/:id`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Mengambil profil pelanggan + statistik & daftar riwayat transaksinya (untuk `CustomerDetailModal.jsx`).

### 7.3 `POST /api/v1/customers`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Validasi:** `name` wajib diisi, `phone` minimal 8 karakter.

**Request Body:**
```json
{
  "name": "Budi Santoso",
  "phone": "081234567890",
  "address": "Jl. Tebet Timur Dalam No. 5, Jakarta Selatan"
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Pelanggan \"Budi Santoso\" berhasil ditambahkan",
  "data": {
    "id": 6,
    "name": "Budi Santoso",
    "phone": "081234567890",
    "address": "Jl. Tebet Timur Dalam No. 5, Jakarta Selatan"
  },
  "meta": null
}
```

### 7.4 `PUT /api/v1/customers/:id`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Memperbarui data pelanggan.

### 7.5 `DELETE /api/v1/customers/:id`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Proteksi:** Mengembalikan `409 Conflict` jika pelanggan masih memiliki minimal 1 transaksi di tabel `transactions` (selaras dengan `ConfirmDialog` blokir hapus di `App.jsx`).

**Response `409 Conflict`:**
```json
{
  "success": false,
  "message": "Untuk menjaga konsistensi riwayat nota cucian, pelanggan dengan transaksi aktif tidak dapat dihapus.",
  "data": null,
  "meta": {
    "code": "CUSTOMER_HAS_TRANSACTIONS",
    "transactionCount": 1
  }
}
```

---

## 8. Layanan & Harga (`/services`)

### 8.1 `GET /api/v1/services`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Query Parameters:** `search`, `activeOnly` (`true`/`false`)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Daftar layanan berhasil diambil",
  "data": [
    {
      "id": 1,
      "name": "Cuci Kering",
      "unit": "kg",
      "price": 7000,
      "durationHours": 48,
      "active": true
    },
    {
      "id": 2,
      "name": "Cuci Setrika",
      "unit": "kg",
      "price": 10000,
      "durationHours": 72,
      "active": true
    },
    {
      "id": 4,
      "name": "Bed Cover",
      "unit": "item",
      "price": 25000,
      "durationHours": 72,
      "active": true
    }
  ],
  "meta": null
}
```

### 8.2 `POST /api/v1/services` *(Khusus `ADMIN`)*
**Request Body:**
```json
{
  "name": "Cuci Ekspres 6 Jam",
  "unit": "kg",
  "price": 18000,
  "durationHours": 6,
  "active": true
}
```
**Response `201 Created`:** Mengembalikan objek layanan baru.

### 8.3 `PUT /api/v1/services/:id` *(Khusus `ADMIN`)*
- **Fungsi:** Mengubah data layanan (`name`, `unit`, `price`, `durationHours`, `active`).

### 8.4 `PATCH /api/v1/services/:id/status` *(Khusus `ADMIN`)*
- **Fungsi:** Mengaktifkan atau menonaktifkan layanan tanpa menghapus riwayat transaksi lama.
**Request Body:** `{ "active": false }`

### 8.5 `DELETE /api/v1/services/:id` *(Khusus `ADMIN`)*
- **Proteksi:** Mengembalikan `409 Conflict` jika layanan sudah digunakan pada tabel `transactions`.

---

## 9. Transaksi & Status Cucian (`/transactions`)

### 9.1 `GET /api/v1/transactions`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Query Parameters:** `search` (kode nota, nama pelanggan, nama layanan, status), `status` (`Semua` atau salah satu dari 6 enum status), `paymentStatus`, `page`, `limit`

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Daftar transaksi berhasil diambil",
  "data": [
    {
      "id": 1,
      "code": "LDR-20261011-001",
      "customerId": 1,
      "customer": {
        "id": 1,
        "name": "Nadia Putri",
        "phone": "081298761234",
        "address": "Jl. Melati No. 18, Jakarta Selatan"
      },
      "serviceId": 2,
      "service": {
        "id": 2,
        "name": "Cuci Setrika",
        "unit": "kg",
        "price": 10000
      },
      "quantity": 4.5,
      "unitPrice": 10000,
      "total": 45000,
      "status": "Disetrika",
      "paymentStatus": "Lunas",
      "paymentMethod": "QRIS",
      "createdAt": "2026-10-11T02:00:00.000Z",
      "estimatedAt": "2026-10-11T22:00:00.000Z"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 5,
      "totalPages": 1
    }
  }
}
```

### 9.2 `GET /api/v1/transactions/:id`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Detail transaksi beserta array `statusHistory` lengkap (untuk `ReceiptModal` dan `Tracking Cucian`).

### 9.3 `POST /api/v1/transactions`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Logika Server (Atomik dalam SQL Transaction):**
  1. Cek `customerId` valid & `serviceId` valid serta `is_active = 1`.
  2. Validasi `quantity > 0`.
  3. Generate `tx_code` unik format `LDR-YYYYMMDD-SEQ` berdasarkan urutan terbesar hari itu di DB.
  4. Hitung `unitPrice = service.unit_price`, `total = Math.round(quantity * unitPrice)`.
  5. Hitung `estimatedAt = createdAt + service.duration_hours`.
  6. Simpan `transactions` dengan `tx_status = 'Menunggu'` dan simpan entri awal ke `transaction_status_histories`.

**Request Body:**
```json
{
  "customerId": 1,
  "serviceId": 2,
  "quantity": 3.5,
  "paymentStatus": "DP",
  "paymentMethod": "QRIS",
  "note": "Pisahkan pakaian putih"
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Transaksi LDR-20261204-001 berhasil dicatat",
  "data": {
    "id": 6,
    "code": "LDR-20261204-001",
    "customerId": 1,
    "serviceId": 2,
    "quantity": 3.5,
    "unitPrice": 10000,
    "total": 35000,
    "status": "Menunggu",
    "paymentStatus": "DP",
    "paymentMethod": "QRIS",
    "createdAt": "2026-12-04T07:00:00.000Z",
    "estimatedAt": "2026-12-07T07:00:00.000Z",
    "statusHistory": [
      {
        "id": 15,
        "status": "Menunggu",
        "note": "Pisahkan pakaian putih",
        "at": "2026-12-04T07:00:00.000Z"
      }
    ]
  },
  "meta": null
}
```

### 9.4 `PATCH /api/v1/transactions/:id/status`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Memperbarui status pengerjaan (`Menunggu`, `Dicuci`, `Dikeringkan`, `Disetrika`, `Siap Diambil`, `Selesai/Diserahkan`) dan mencatat entri baru di `transaction_status_histories` secara atomik.

**Request Body:**
```json
{
  "status": "Siap Diambil",
  "note": "Quality check selesai, pakaian siap diambil pelanggan"
}
```

**Response `200 OK`:** Mengembalikan data transaksi terbaru beserta seluruh `statusHistory`.

### 9.5 `PATCH /api/v1/transactions/:id/payment`
- **Akses:** Authenticated (`ADMIN`, `STAFF`)
- **Fungsi:** Memperbarui `paymentStatus` (`Belum Bayar`, `DP`, `Lunas`) dan `paymentMethod` (`Tunai`, `Transfer`, `QRIS`).

**Request Body:**
```json
{
  "paymentStatus": "Lunas",
  "paymentMethod": "Transfer"
}
```

---

## 10. Tracking Cucian Publik (`/tracking`)

### `GET /api/v1/tracking/:code`
- **Akses:** Public (Tanpa JWT — untuk `PublicTrackingModal.jsx`)
- **Fungsi:** Mencari status transaksi berdasarkan `code` (case-insensitive, misal `LDR-20261011-001`).
- **Privasi:** Tidak mengembalikan alamat lengkap atau nomor HP utuh pelanggan agar aman diakses publik; hanya menampilkan nama pelanggan (atau nama tersamar sesuai kebutuhan) beserta rincian layanan, total/status bayar, estimasi selesai, dan timeline `statusHistory`.

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Data tracking cucian ditemukan",
  "data": {
    "id": 1,
    "code": "LDR-20261011-001",
    "customerName": "Nadia Putri",
    "serviceName": "Cuci Setrika",
    "unit": "kg",
    "quantity": 4.5,
    "unitPrice": 10000,
    "total": 45000,
    "status": "Disetrika",
    "paymentStatus": "Lunas",
    "paymentMethod": "QRIS",
    "createdAt": "2026-10-11T02:00:00.000Z",
    "estimatedAt": "2026-10-11T22:00:00.000Z",
    "statusHistory": [
      {
        "status": "Menunggu",
        "at": "2026-10-11T02:00:00.000Z",
        "note": "Cucian diterima"
      },
      {
        "status": "Disetrika",
        "at": "2026-10-11T07:00:00.000Z",
        "note": "Sedang disetrika"
      }
    ]
  },
  "meta": null
}
```

**Response `404 Not Found`:**
```json
{
  "success": false,
  "message": "Nomor transaksi \"LDR-20261011-999\" tidak ditemukan.",
  "data": null,
  "meta": {
    "code": "TRACKING_NOT_FOUND"
  }
}
```

---

## 11. Laporan Keuangan & Pengaturan Outlet (`/reports` & `/settings`)

### 11.1 `GET /api/v1/reports/transactions` *(Khusus `ADMIN`)*
- **Query Parameters:** `startDate` (`YYYY-MM-DD`), `endDate` (`YYYY-MM-DD`)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Laporan transaksi berhasil dimuat",
  "data": {
    "summary": {
      "totalTransactions": 5,
      "paidRevenue": 120000,
      "unpaidReceivable": 56000
    },
    "transactions": [
      {
        "id": 1,
        "code": "LDR-20261011-001",
        "createdAt": "2026-10-11T02:00:00.000Z",
        "customerName": "Nadia Putri",
        "serviceName": "Cuci Setrika",
        "quantity": 4.5,
        "unit": "kg",
        "total": 45000,
        "status": "Disetrika",
        "paymentStatus": "Lunas",
        "paymentMethod": "QRIS"
      }
    ]
  },
  "meta": {
    "startDate": "2026-10-09",
    "endDate": "2026-10-11"
  }
}
```

### 11.2 `GET /api/v1/reports/transactions/export` *(Khusus `ADMIN`)*
- **Query Parameters:** `startDate`, `endDate`
- **Response:** `200 OK` dengan header `Content-Type: text/csv; charset=utf-8` dan `Content-Disposition: attachment; filename="laporan-laundry.csv"` (diawali UTF-8 BOM `\uFEFF`, kolom selaras dengan `exportTransactionsToCSV` pada `laundry/src/data/formatters.js`).

### 11.3 `GET /api/v1/settings/store` *(Authenticated)* & `PUT /api/v1/settings/store` *(Khusus `ADMIN`)*
- **Fungsi:** Membaca atau memperbarui identitas outlet (`outletName`, `outletTagline`, `branchLabel`, `outletAddress`, `outletPhone`, `outletNib`, `defaultNoteFooter`) untuk keperluan kop nota thermal dan laporan cetak.
