const { badRequest, forbidden, conflict } = require("./httpError");
const { parseTanggal, tanggalHariIni } = require("./tanggal");

function cekTanggalMagang(nilai, peserta) {
  if (!peserta.tanggalMulai || !peserta.tanggalSelesai) {
    throw forbidden("Periode magang belum diatur admin.");
  }
  const tanggal = parseTanggal(nilai);
  if (!tanggal) throw badRequest("Tanggal harus berformat YYYY-MM-DD.");
  if (nilai > tanggalHariIni()) throw badRequest("Tanggal tidak boleh di masa depan.");
  if (tanggal < peserta.tanggalMulai) throw badRequest("Tanggal sebelum mulai magang.");
  if (tanggal > peserta.tanggalSelesai) throw badRequest("Tanggal setelah selesai magang.");
  return tanggal;
}

// Semua perubahan kegiatan dan kehadiran mengambil kunci peserta yang sama.
async function kunciPeserta(db, id) {
  await db.$queryRaw`SELECT id FROM peserta WHERE id = ${id} FOR UPDATE`;
}

async function kunciPesertaByUser(db, userId) {
  const rows = await db.$queryRaw`SELECT id FROM peserta WHERE user_id = ${userId} FOR UPDATE`;
  if (!rows.length) throw forbidden("Akun peserta tidak ditemukan.");
  return rows[0].id;
}

async function pastikanHadir(db, pesertaId, tanggal) {
  const lama = await db.kehadiran.findUnique({
    where: { pesertaId_tanggal: { pesertaId, tanggal } },
    select: { status: { select: { nama: true } } },
  });
  if (lama?.status.nama === "HADIR") return;
  if (lama) throw conflict("Tanggal ini sudah tercatat sebagai izin, sakit, atau alpa.");
  await db.kehadiran.create({
    data: {
      peserta: { connect: { id: pesertaId } },
      tanggal,
      status: { connect: { nama: "HADIR" } },
    },
  });
}

async function bersihkanHadir(db, pesertaId, tanggal) {
  const jumlah = await db.kegiatan.count({ where: { pesertaId, tanggal, dihapusPada: null } });
  if (jumlah) return;
  const hadir = await db.kehadiran.findUnique({
    where: { pesertaId_tanggal: { pesertaId, tanggal } },
    select: { id: true, checkInPada: true, checkOutPada: true, status: { select: { nama: true } } },
  });
  if (!hadir || hadir.status.nama !== "HADIR") return;
  if (hadir.checkInPada || hadir.checkOutPada) {
    throw conflict(
      "Kegiatan terakhir tidak dapat dihapus atau dipindah karena ada catatan waktu hadir.",
    );
  }
  await db.kehadiran.delete({ where: { id: hadir.id } });
}

module.exports = {
  cekTanggalMagang,
  kunciPeserta,
  kunciPesertaByUser,
  pastikanHadir,
  bersihkanHadir,
};
