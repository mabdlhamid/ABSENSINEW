-- Perubahan:
--   1. Semua ID menjadi UUID (CHAR(36)) - data lama dipertahankan.
--   2. Enum menjadi tabel master.
--   3. Fitur jenis kegiatan dihapus (DATA jenis_kegiatan DIBUANG).
--   4. Soft delete pada kegiatan.
-- PENTING: backup database sebelum menjalankan. DDL MySQL tidak bisa di-rollback.

-- ========== 1. Lepas semua foreign key yang akan diubah ==========
ALTER TABLE `peserta` DROP FOREIGN KEY `peserta_user_id_fkey`, DROP FOREIGN KEY `peserta_ci_user_id_fkey`;
ALTER TABLE `kegiatan` DROP FOREIGN KEY `kegiatan_peserta_id_fkey`, DROP FOREIGN KEY `kegiatan_jenis_id_fkey`;
ALTER TABLE `feedback` DROP FOREIGN KEY `feedback_kegiatan_id_fkey`, DROP FOREIGN KEY `feedback_ci_user_id_fkey`;
ALTER TABLE `kehadiran` DROP FOREIGN KEY `kehadiran_peserta_id_fkey`, DROP FOREIGN KEY `kehadiran_disetujui_oleh_fkey`;
ALTER TABLE `monitoring` DROP FOREIGN KEY `monitoring_peserta_id_fkey`, DROP FOREIGN KEY `monitoring_ci_user_id_fkey`;

-- ========== 2. Hapus fitur jenis kegiatan ==========
ALTER TABLE `kegiatan` DROP INDEX `kegiatan_jenis_id_idx`, DROP COLUMN `jenis_id`;
DROP TABLE `jenis_kegiatan`;

-- ========== 3. Ubah kolom ID dari INTEGER ke CHAR(36) ==========
-- Nilai lama sementara tersimpan sebagai teks ('1', '2', ...), lalu diganti UUID di langkah 4.
ALTER TABLE `users`
    MODIFY `id` CHAR(36) NOT NULL;
ALTER TABLE `peserta`
    MODIFY `id` CHAR(36) NOT NULL,
    MODIFY `user_id` CHAR(36) NOT NULL,
    MODIFY `ci_user_id` CHAR(36) NULL;
ALTER TABLE `kegiatan`
    MODIFY `id` CHAR(36) NOT NULL,
    MODIFY `peserta_id` CHAR(36) NOT NULL;
ALTER TABLE `feedback`
    MODIFY `id` CHAR(36) NOT NULL,
    MODIFY `kegiatan_id` CHAR(36) NOT NULL,
    MODIFY `ci_user_id` CHAR(36) NULL;
ALTER TABLE `kehadiran`
    MODIFY `id` CHAR(36) NOT NULL,
    MODIFY `peserta_id` CHAR(36) NOT NULL,
    MODIFY `disetujui_oleh` CHAR(36) NULL;
ALTER TABLE `monitoring`
    MODIFY `id` CHAR(36) NOT NULL,
    MODIFY `peserta_id` CHAR(36) NOT NULL,
    MODIFY `ci_user_id` CHAR(36) NULL;

-- ========== 4. Ganti nilai ID lama dengan UUID ==========

-- users: simpan pasangan (id lama -> id baru), lalu perbarui semua yang merujuk.
CREATE TABLE `_peta_id` (
    `lama` CHAR(36) NOT NULL PRIMARY KEY,
    `baru` CHAR(36) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `_peta_id` (`lama`, `baru`) SELECT `id`, UUID() FROM `users`;
UPDATE `peserta` JOIN `_peta_id` ON `peserta`.`user_id` = `_peta_id`.`lama` SET `peserta`.`user_id` = `_peta_id`.`baru`;
UPDATE `peserta` JOIN `_peta_id` ON `peserta`.`ci_user_id` = `_peta_id`.`lama` SET `peserta`.`ci_user_id` = `_peta_id`.`baru`;
UPDATE `feedback` JOIN `_peta_id` ON `feedback`.`ci_user_id` = `_peta_id`.`lama` SET `feedback`.`ci_user_id` = `_peta_id`.`baru`;
UPDATE `kehadiran` JOIN `_peta_id` ON `kehadiran`.`disetujui_oleh` = `_peta_id`.`lama` SET `kehadiran`.`disetujui_oleh` = `_peta_id`.`baru`;
UPDATE `monitoring` JOIN `_peta_id` ON `monitoring`.`ci_user_id` = `_peta_id`.`lama` SET `monitoring`.`ci_user_id` = `_peta_id`.`baru`;
UPDATE `users` JOIN `_peta_id` ON `users`.`id` = `_peta_id`.`lama` SET `users`.`id` = `_peta_id`.`baru`;
DROP TABLE `_peta_id`;

-- peserta: simpan pasangan (id lama -> id baru), lalu perbarui semua yang merujuk.
CREATE TABLE `_peta_id` (
    `lama` CHAR(36) NOT NULL PRIMARY KEY,
    `baru` CHAR(36) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `_peta_id` (`lama`, `baru`) SELECT `id`, UUID() FROM `peserta`;
UPDATE `kegiatan` JOIN `_peta_id` ON `kegiatan`.`peserta_id` = `_peta_id`.`lama` SET `kegiatan`.`peserta_id` = `_peta_id`.`baru`;
UPDATE `kehadiran` JOIN `_peta_id` ON `kehadiran`.`peserta_id` = `_peta_id`.`lama` SET `kehadiran`.`peserta_id` = `_peta_id`.`baru`;
UPDATE `monitoring` JOIN `_peta_id` ON `monitoring`.`peserta_id` = `_peta_id`.`lama` SET `monitoring`.`peserta_id` = `_peta_id`.`baru`;
UPDATE `peserta` JOIN `_peta_id` ON `peserta`.`id` = `_peta_id`.`lama` SET `peserta`.`id` = `_peta_id`.`baru`;
DROP TABLE `_peta_id`;

-- kegiatan: simpan pasangan (id lama -> id baru), lalu perbarui semua yang merujuk.
CREATE TABLE `_peta_id` (
    `lama` CHAR(36) NOT NULL PRIMARY KEY,
    `baru` CHAR(36) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `_peta_id` (`lama`, `baru`) SELECT `id`, UUID() FROM `kegiatan`;
UPDATE `feedback` JOIN `_peta_id` ON `feedback`.`kegiatan_id` = `_peta_id`.`lama` SET `feedback`.`kegiatan_id` = `_peta_id`.`baru`;
UPDATE `kegiatan` JOIN `_peta_id` ON `kegiatan`.`id` = `_peta_id`.`lama` SET `kegiatan`.`id` = `_peta_id`.`baru`;
DROP TABLE `_peta_id`;
UPDATE `feedback` SET `id` = UUID();
UPDATE `kehadiran` SET `id` = UUID();
UPDATE `monitoring` SET `id` = UUID();

-- ========== 5. Role: pastikan 3 role ada dan ID-nya UUID ==========
INSERT INTO `roles` (`id`, `nama`)
SELECT UUID(), `daftar`.`nama`
FROM (SELECT 'Admin' AS `nama` UNION ALL SELECT 'Mentor CI' UNION ALL SELECT 'Peserta') AS `daftar`
WHERE NOT EXISTS (SELECT 1 FROM `roles` WHERE `roles`.`nama` = `daftar`.`nama`);

-- users.role_id ikut berubah otomatis (ON UPDATE CASCADE).
UPDATE `roles` SET `id` = UUID() WHERE CHAR_LENGTH(`id`) <> 36;

-- ========== 6. Tabel master pengganti enum ==========

CREATE TABLE `status_peserta` (
    `id` CHAR(36) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    UNIQUE INDEX `status_peserta_nama_key`(`nama`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `status_peserta` (`id`, `nama`) VALUES
    (UUID(), 'AKTIF'),
    (UUID(), 'SELESAI'),
    (UUID(), 'DIBATALKAN');

CREATE TABLE `status_kegiatan` (
    `id` CHAR(36) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    UNIQUE INDEX `status_kegiatan_nama_key`(`nama`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `status_kegiatan` (`id`, `nama`) VALUES
    (UUID(), 'MENUNGGU'),
    (UUID(), 'DISETUJUI'),
    (UUID(), 'PERLU_REVISI'),
    (UUID(), 'DITOLAK');

CREATE TABLE `status_kehadiran` (
    `id` CHAR(36) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    UNIQUE INDEX `status_kehadiran_nama_key`(`nama`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `status_kehadiran` (`id`, `nama`) VALUES
    (UUID(), 'HADIR'),
    (UUID(), 'IZIN'),
    (UUID(), 'SAKIT'),
    (UUID(), 'ALPA');

CREATE TABLE `status_persetujuan` (
    `id` CHAR(36) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    UNIQUE INDEX `status_persetujuan_nama_key`(`nama`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `status_persetujuan` (`id`, `nama`) VALUES
    (UUID(), 'MENUNGGU'),
    (UUID(), 'DISETUJUI'),
    (UUID(), 'DITOLAK');

CREATE TABLE `status_monitoring` (
    `id` CHAR(36) NOT NULL,
    `nama` VARCHAR(100) NOT NULL,
    UNIQUE INDEX `status_monitoring_nama_key`(`nama`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
INSERT INTO `status_monitoring` (`id`, `nama`) VALUES
    (UUID(), 'BERJALAN'),
    (UUID(), 'PERLU_PERHATIAN'),
    (UUID(), 'SELESAI');

-- ========== 7. Pindahkan nilai enum ke kolom relasi ==========

ALTER TABLE `peserta` ADD COLUMN `status_id` CHAR(36) NULL;
UPDATE `peserta` JOIN `status_peserta` ON `status_peserta`.`nama` = `peserta`.`status` SET `peserta`.`status_id` = `status_peserta`.`id`;

ALTER TABLE `kegiatan` ADD COLUMN `status_id` CHAR(36) NULL;
UPDATE `kegiatan` JOIN `status_kegiatan` ON `status_kegiatan`.`nama` = `kegiatan`.`status` SET `kegiatan`.`status_id` = `status_kegiatan`.`id`;

ALTER TABLE `kehadiran` ADD COLUMN `status_id` CHAR(36) NULL;
UPDATE `kehadiran` JOIN `status_kehadiran` ON `status_kehadiran`.`nama` = `kehadiran`.`status` SET `kehadiran`.`status_id` = `status_kehadiran`.`id`;

ALTER TABLE `kehadiran` ADD COLUMN `status_persetujuan_id` CHAR(36) NULL;
UPDATE `kehadiran` JOIN `status_persetujuan` ON `status_persetujuan`.`nama` = `kehadiran`.`status_persetujuan` SET `kehadiran`.`status_persetujuan_id` = `status_persetujuan`.`id`;

ALTER TABLE `monitoring` ADD COLUMN `status_id` CHAR(36) NULL;
UPDATE `monitoring` JOIN `status_monitoring` ON `status_monitoring`.`nama` = `monitoring`.`status` SET `monitoring`.`status_id` = `status_monitoring`.`id`;

ALTER TABLE `peserta`
    DROP INDEX `peserta_status_idx`,
    DROP COLUMN `status`,
    MODIFY `status_id` CHAR(36) NOT NULL,
    ADD INDEX `peserta_status_id_idx`(`status_id`);

ALTER TABLE `kegiatan`
    DROP INDEX `kegiatan_status_idx`,
    DROP COLUMN `status`,
    MODIFY `status_id` CHAR(36) NOT NULL,
    ADD COLUMN `dihapus_pada` DATETIME(3) NULL,
    ADD INDEX `kegiatan_status_id_idx`(`status_id`);

ALTER TABLE `kehadiran`
    DROP INDEX `kehadiran_status_persetujuan_tanggal_idx`,
    DROP COLUMN `status`,
    DROP COLUMN `status_persetujuan`,
    MODIFY `status_id` CHAR(36) NOT NULL,
    ADD INDEX `kehadiran_status_id_idx`(`status_id`),
    ADD INDEX `kehadiran_status_persetujuan_id_tanggal_idx`(`status_persetujuan_id`, `tanggal`);

ALTER TABLE `monitoring`
    DROP INDEX `monitoring_status_idx`,
    DROP COLUMN `status`,
    MODIFY `status_id` CHAR(36) NOT NULL,
    ADD INDEX `monitoring_status_id_idx`(`status_id`);

-- ========== 8. Pasang kembali foreign key ==========
ALTER TABLE `peserta` ADD CONSTRAINT `peserta_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `peserta` ADD CONSTRAINT `peserta_ci_user_id_fkey` FOREIGN KEY (`ci_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `peserta` ADD CONSTRAINT `peserta_status_id_fkey` FOREIGN KEY (`status_id`) REFERENCES `status_peserta`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `kegiatan` ADD CONSTRAINT `kegiatan_peserta_id_fkey` FOREIGN KEY (`peserta_id`) REFERENCES `peserta`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `kegiatan` ADD CONSTRAINT `kegiatan_status_id_fkey` FOREIGN KEY (`status_id`) REFERENCES `status_kegiatan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `feedback` ADD CONSTRAINT `feedback_kegiatan_id_fkey` FOREIGN KEY (`kegiatan_id`) REFERENCES `kegiatan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `feedback` ADD CONSTRAINT `feedback_ci_user_id_fkey` FOREIGN KEY (`ci_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `kehadiran` ADD CONSTRAINT `kehadiran_peserta_id_fkey` FOREIGN KEY (`peserta_id`) REFERENCES `peserta`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `kehadiran` ADD CONSTRAINT `kehadiran_disetujui_oleh_fkey` FOREIGN KEY (`disetujui_oleh`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `kehadiran` ADD CONSTRAINT `kehadiran_status_id_fkey` FOREIGN KEY (`status_id`) REFERENCES `status_kehadiran`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `kehadiran` ADD CONSTRAINT `kehadiran_status_persetujuan_id_fkey` FOREIGN KEY (`status_persetujuan_id`) REFERENCES `status_persetujuan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `monitoring` ADD CONSTRAINT `monitoring_peserta_id_fkey` FOREIGN KEY (`peserta_id`) REFERENCES `peserta`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `monitoring` ADD CONSTRAINT `monitoring_ci_user_id_fkey` FOREIGN KEY (`ci_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `monitoring` ADD CONSTRAINT `monitoring_status_id_fkey` FOREIGN KEY (`status_id`) REFERENCES `status_monitoring`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
