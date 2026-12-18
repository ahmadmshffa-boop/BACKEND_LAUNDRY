-- ============================================================================
-- TETETH LAUNDRY (TETEH OS) — DATABASE SCHEMA & DEMO SEED DATA
-- Target Engine  : MySQL 8.0+ (InnoDB, utf8mb4_unicode_ci)
-- Tech Stack     : Express.js + mysql2/promise (Tanpa ORM)
-- Sumber Data    : Konversi dari laundry/src/data/seed.js, formatters.js,
--                  dan komponen frontend (App.jsx, ReceiptModal.jsx)
-- Catatan        : Penamaan kolom menghindari SQL reserved keywords.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `teteh_laundry`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `teteh_laundry`;

-- ----------------------------------------------------------------------------
-- 1. TABEL PENGGUNA / AKUN OPERASIONAL (`users`)
-- Menggantikan login simulasi frontend & mendukung fitur Kelola Akun (RBAC)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `user_role` ENUM('ADMIN', 'STAFF') NOT NULL DEFAULT 'STAFF',
  `account_status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role_status` (`user_role`, `account_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. TABEL KONFIGURASI OUTLET (`store_settings`)
-- Menyimpan identitas toko untuk header struk thermal, nota A4, & laporan
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `store_settings` (
  `id` TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(60) NOT NULL,
  `outlet_name` VARCHAR(120) NOT NULL,
  `outlet_tagline` VARCHAR(150) NOT NULL,
  `branch_label` VARCHAR(80) NOT NULL,
  `outlet_address` VARCHAR(255) NOT NULL,
  `outlet_phone` VARCHAR(40) NOT NULL,
  `outlet_nib` VARCHAR(60) DEFAULT NULL,
  `default_note_footer` VARCHAR(255) DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_store_settings_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. TABEL PELANGGAN (`customers`)
-- Sumber: initialCustomers di laundry/src/data/seed.js
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `customer_name` VARCHAR(120) NOT NULL,
  `phone_number` VARCHAR(30) NOT NULL,
  `street_address` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_customers_name` (`customer_name`),
  KEY `idx_customers_phone` (`phone_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. TABEL LAYANAN & HARGA (`services`)
-- Sumber: initialServices di laundry/src/data/seed.js
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `services` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `service_name` VARCHAR(120) NOT NULL,
  `unit_type` ENUM('kg', 'item') NOT NULL DEFAULT 'kg',
  `unit_price` INT UNSIGNED NOT NULL,
  `duration_hours` INT UNSIGNED NOT NULL DEFAULT 48,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_services_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. TABEL TRANSAKSI CUCIAN (`transactions`)
-- Sumber: initialTransactions di laundry/src/data/seed.js
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tx_code` VARCHAR(32) NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `service_id` BIGINT UNSIGNED NOT NULL,
  `handled_by_user_id` BIGINT UNSIGNED NULL,
  `qty_amount` DECIMAL(10, 2) NOT NULL,
  `unit_price_snapshot` INT UNSIGNED NOT NULL,
  `total_amount` INT UNSIGNED NOT NULL,
  `tx_status` ENUM(
    'Menunggu',
    'Dicuci',
    'Dikeringkan',
    'Disetrika',
    'Siap Diambil',
    'Selesai/Diserahkan'
  ) NOT NULL DEFAULT 'Menunggu',
  `payment_status` ENUM('Belum Bayar', 'DP', 'Lunas') NOT NULL DEFAULT 'Belum Bayar',
  `payment_method` ENUM('Tunai', 'Transfer', 'QRIS') NOT NULL DEFAULT 'Tunai',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `estimated_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_transactions_tx_code` (`tx_code`),
  KEY `idx_transactions_customer` (`customer_id`),
  KEY `idx_transactions_service` (`service_id`),
  KEY `idx_transactions_user` (`handled_by_user_id`),
  KEY `idx_transactions_status` (`tx_status`),
  KEY `idx_transactions_payment_status` (`payment_status`),
  KEY `idx_transactions_created_at` (`created_at`),
  CONSTRAINT `fk_transactions_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_transactions_service`
    FOREIGN KEY (`service_id`) REFERENCES `services` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_transactions_handled_by`
    FOREIGN KEY (`handled_by_user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. TABEL RIWAYAT STATUS CUCIAN (`transaction_status_histories`)
-- Sumber: statusHistory[] di initialTransactions (laundry/src/data/seed.js)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `transaction_status_histories` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `transaction_id` BIGINT UNSIGNED NOT NULL,
  `recorded_status` ENUM(
    'Menunggu',
    'Dicuci',
    'Dikeringkan',
    'Disetrika',
    'Siap Diambil',
    'Selesai/Diserahkan'
  ) NOT NULL,
  `status_note` VARCHAR(255) NOT NULL,
  `updated_by_user_id` BIGINT UNSIGNED NULL,
  `recorded_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_history_tx_recorded` (`transaction_id`, `recorded_at`),
  CONSTRAINT `fk_history_transaction`
    FOREIGN KEY (`transaction_id`) REFERENCES `transactions` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_history_user`
    FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SEED DATA AWAL (IDEMPOTENT INSERT IGNORE)
-- ============================================================================

-- Seed 1: Users Default
-- Catatan: Nilai password_hash di bawah adalah placeholder bcrypt untuk 'laundry123'.
-- Saat inisialisasi Phase 2 (Auth), pastikan script seed/register menghasilkan hash bcrypt asli via bcryptjs.
INSERT IGNORE INTO `users` (`id`, `username`, `full_name`, `email`, `password_hash`, `user_role`, `account_status`) VALUES
  (1, 'admin', 'Admin FreshFold', 'admin@tetehlaundry.local', '$2b$10$PLACEHOLDER_REPLACE_WITH_REAL_BCRYPT_HASH_FOR_LAUNDRY123', 'ADMIN', 'ACTIVE'),
  (2, 'pegawai', 'Staf Operasional', 'pegawai@tetehlaundry.local', '$2b$10$PLACEHOLDER_REPLACE_WITH_REAL_BCRYPT_HASH_FOR_LAUNDRY123', 'STAFF', 'ACTIVE');

-- Seed 2: Konfigurasi Outlet (selaras dengan Sidebar.jsx & ReceiptModal.jsx)
INSERT IGNORE INTO `store_settings` (`id`, `setting_key`, `outlet_name`, `outlet_tagline`, `branch_label`, `outlet_address`, `outlet_phone`, `outlet_nib`, `default_note_footer`) VALUES
  (1, 'primary_outlet', 'TETEH LAUNDRY', 'WET CLEAN & EXPRESS SERVICE', 'BUKIT DURI', 'Jl. ROOS BARAT 4 Jakarta Selatan', '0857-7265-4880', '021 8304279', 'Simpan nota ini sebagai bukti pengambilan & pelacakan status cucian.');

-- Seed 3: Pelanggan (initialCustomers)
INSERT IGNORE INTO `customers` (`id`, `customer_name`, `phone_number`, `street_address`) VALUES
  (1, 'Nadia Putri', '081298761234', 'Jl. Melati No. 18, Jakarta Selatan'),
  (2, 'Rizky Pratama', '081377665544', 'Jl. Cendana No. 4, Jakarta Selatan'),
  (3, 'Dewi Anggraini', '085612340987', 'Jl. Kemang Raya No. 21, Jakarta Selatan'),
  (4, 'Fajar Ramadhan', '082112223333', 'Jl. Wijaya Kusuma No. 9, Jakarta Selatan'),
  (5, 'Siti Rahma', '081900112233', 'Jl. Mampang Prapatan, Jakarta Selatan');

-- Seed 4: Layanan & Harga (initialServices)
INSERT IGNORE INTO `services` (`id`, `service_name`, `unit_type`, `unit_price`, `duration_hours`, `is_active`) VALUES
  (1, 'Cuci Kering', 'kg', 7000, 48, 1),
  (2, 'Cuci Setrika', 'kg', 10000, 72, 1),
  (3, 'Setrika Saja', 'kg', 6000, 24, 1),
  (4, 'Bed Cover', 'item', 25000, 72, 1);

-- Seed 5: Transaksi Cucian (initialTransactions)
-- Referensi waktu relatif pada seed.js (base tanggal 2026-10-11 09:00:00 agar selaras dengan kode LDR-20261011-xxx)
INSERT IGNORE INTO `transactions` (
  `id`, `tx_code`, `customer_id`, `service_id`, `handled_by_user_id`,
  `qty_amount`, `unit_price_snapshot`, `total_amount`,
  `tx_status`, `payment_status`, `payment_method`,
  `created_at`, `estimated_at`
) VALUES
  (1, 'LDR-20261011-001', 1, 2, 1, 4.50, 10000, 45000, 'Disetrika', 'Lunas', 'QRIS', '2026-10-11 09:00:00', '2026-10-12 05:00:00'),
  (2, 'LDR-20261011-002', 2, 1, 2, 3.00, 7000, 21000, 'Dicuci', 'Belum Bayar', 'Tunai', '2026-10-11 09:30:00', '2026-10-12 15:30:00'),
  (3, 'LDR-20261010-003', 3, 2, 2, 6.00, 10000, 60000, 'Siap Diambil', 'Lunas', 'Transfer', '2026-10-10 10:00:00', '2026-10-11 13:00:00'),
  (4, 'LDR-20261009-004', 4, 3, 1, 2.50, 6000, 15000, 'Selesai/Diserahkan', 'Lunas', 'Tunai', '2026-10-09 08:30:00', '2026-10-10 08:30:00'),
  (5, 'LDR-20261011-005', 5, 1, 2, 5.00, 7000, 35000, 'Menunggu', 'DP', 'Transfer', '2026-10-11 10:15:00', '2026-10-13 04:15:00');

-- Seed 6: Riwayat Status Transaksi (statusHistory)
INSERT IGNORE INTO `transaction_status_histories` (`id`, `transaction_id`, `recorded_status`, `status_note`, `updated_by_user_id`, `recorded_at`) VALUES
  (1, 1, 'Menunggu', 'Cucian diterima', 1, '2026-10-11 09:00:00'),
  (2, 1, 'Dicuci', 'Mulai proses pencucian', 2, '2026-10-11 10:00:00'),
  (3, 1, 'Dikeringkan', 'Selesai dicuci', 2, '2026-10-11 12:30:00'),
  (4, 1, 'Disetrika', 'Sedang disetrika', 2, '2026-10-11 14:00:00'),

  (5, 2, 'Menunggu', 'Cucian diterima', 2, '2026-10-11 09:30:00'),
  (6, 2, 'Dicuci', 'Mulai proses pencucian', 2, '2026-10-11 11:00:00'),

  (7, 3, 'Menunggu', 'Cucian diterima', 2, '2026-10-10 10:00:00'),
  (8, 3, 'Dicuci', 'Mulai dicuci', 2, '2026-10-10 11:00:00'),
  (9, 3, 'Dikeringkan', 'Proses pengeringan', 2, '2026-10-10 14:00:00'),
  (10, 3, 'Disetrika', 'Proses setrika', 2, '2026-10-10 16:30:00'),
  (11, 3, 'Siap Diambil', 'Quality check selesai', 1, '2026-10-11 08:30:00'),

  (12, 4, 'Menunggu', 'Cucian diterima', 1, '2026-10-09 08:30:00'),
  (13, 4, 'Selesai/Diserahkan', 'Pesanan diserahkan', 1, '2026-10-10 09:00:00'),

  (14, 5, 'Menunggu', 'Cucian diterima', 2, '2026-10-11 10:15:00');
