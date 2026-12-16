/**
 * Nilai tabel master. Satu-satunya tempat menuliskan nama status dan role.
 * Isinya harus sama dengan baris di database (lihat folder prisma/migrations).
 */

// Kode role yang dipakai di API dan di route.
const ROLE = Object.freeze({
  ADMIN: "ADMIN",
  MENTOR_CI: "MENTOR_CI",
  PESERTA: "PESERTA",
});

// Kolom `nama` di tabel `roles` untuk tiap kode role.
const NAMA_ROLE = Object.freeze({
  [ROLE.ADMIN]: "Admin",
  [ROLE.MENTOR_CI]: "Mentor CI",
  [ROLE.PESERTA]: "Peserta",
});

// Kebalikan dari NAMA_ROLE: "Mentor CI" -> "MENTOR_CI".
function kodeRole(namaRole) {
  return Object.keys(NAMA_ROLE).find((kode) => NAMA_ROLE[kode] === namaRole);
}

const STATUS_PESERTA = Object.freeze({
  AKTIF: "AKTIF",
  SELESAI: "SELESAI",
  DIBATALKAN: "DIBATALKAN",
});

const STATUS_KEGIATAN = Object.freeze({
  MENUNGGU: "MENUNGGU",
  DISETUJUI: "DISETUJUI",
  PERLU_REVISI: "PERLU_REVISI",
  DITOLAK: "DITOLAK",
});

module.exports = { ROLE, NAMA_ROLE, kodeRole, STATUS_PESERTA, STATUS_KEGIATAN };
