/** Bentuk data kegiatan dan feedback yang dikirim ke klien. */
const { formatTanggal } = require("../utils/tanggal");

function feedbackResponse(feedback) {
  const { penulis } = feedback;

  return {
    id: feedback.id,
    kegiatanId: feedback.kegiatanId,
    isi: feedback.isi,
    penulis: penulis ? { id: penulis.id, nama: penulis.nama } : null,
    dibuatPada: feedback.dibuatPada,
  };
}

function kegiatanResponse(kegiatan) {
  const { peserta, status, feedback } = kegiatan;

  return {
    id: kegiatan.id,
    pesertaId: kegiatan.pesertaId,
    tanggal: formatTanggal(kegiatan.tanggal),
    judul: kegiatan.judul,
    uraian: kegiatan.uraian,
    status: status.nama,
    peserta: { id: peserta.id, userId: peserta.userId, nama: peserta.user.nama },
    // Hanya ada pada response detail.
    feedback: feedback?.map(feedbackResponse),
    dibuatPada: kegiatan.dibuatPada,
    diperbaruiPada: kegiatan.diperbaruiPada,
  };
}

module.exports = { kegiatanResponse, feedbackResponse };
