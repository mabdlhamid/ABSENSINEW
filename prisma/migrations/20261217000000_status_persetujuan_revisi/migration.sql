INSERT INTO `status_persetujuan` (`id`, `nama`)
SELECT UUID(), 'PERLU_REVISI'
WHERE NOT EXISTS (SELECT 1 FROM `status_persetujuan` WHERE `nama` = 'PERLU_REVISI');
