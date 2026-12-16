/** Controller hanya: ambil input -> validasi -> panggil service -> kirim response. */
const kegiatanService = require("../services/kegiatan.service");
const { kegiatanResponse, feedbackResponse } = require("../responses/kegiatan.response");
const validator = require("../validators/kegiatan.validator");
const { wajibUuid } = require("../validators/common.validator");

const ambilId = (req) => wajibUuid(req.params.id, "ID");

// GET /api/kegiatan
async function daftar(req, res) {
  const filter = validator.validasiFilterKegiatan(req.query);
  const { items, meta } = await kegiatanService.daftarKegiatan(req.user, filter);
  res.json({ data: items.map(kegiatanResponse), meta });
}

// GET /api/kegiatan/:id
async function detail(req, res) {
  const kegiatan = await kegiatanService.detailKegiatan(req.user, ambilId(req));
  res.json({ kegiatan: kegiatanResponse(kegiatan) });
}

// POST /api/kegiatan
async function buat(req, res) {
  const input = validator.validasiKegiatanBaru(req.body ?? {});
  const kegiatan = await kegiatanService.buatKegiatan(req.user, input);
  res.status(201).json({ kegiatan: kegiatanResponse(kegiatan) });
}

// PATCH /api/kegiatan/:id
async function ubah(req, res) {
  const id = ambilId(req);
  const perubahan = validator.validasiPerubahanKegiatan(req.body ?? {});
  const kegiatan = await kegiatanService.ubahKegiatan(req.user, id, perubahan);
  res.json({ kegiatan: kegiatanResponse(kegiatan) });
}

// DELETE /api/kegiatan/:id
async function hapus(req, res) {
  await kegiatanService.hapusKegiatan(req.user, ambilId(req));
  res.status(204).end();
}

// PATCH /api/kegiatan/:id/status
async function tinjau(req, res) {
  const id = ambilId(req);
  const tinjauan = validator.validasiTinjauan(req.body ?? {});
  const kegiatan = await kegiatanService.tinjauKegiatan(req.user, id, tinjauan);
  res.json({ kegiatan: kegiatanResponse(kegiatan) });
}

// POST /api/kegiatan/:id/feedback
async function tambahFeedback(req, res) {
  const id = ambilId(req);
  const isi = validator.validasiCatatan(req.body?.isi);
  const feedback = await kegiatanService.tambahFeedback(req.user, id, isi);
  res.status(201).json({ feedback: feedbackResponse(feedback) });
}

module.exports = { daftar, detail, buat, ubah, hapus, tinjau, tambahFeedback };
