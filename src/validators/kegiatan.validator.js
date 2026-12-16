/**
 * Validasi input kegiatan.
 * Setiap fungsi `validasi...` mengembalikan data yang sudah bersih, atau melempar error 400.
 */
const { STATUS_KEGIATAN } = require("../constants/master");
const { badRequest } = require("../utils/httpError");
const { parseTanggal } = require("../utils/tanggal");
const { wajibUuid, wajibTeks } = require("./common.validator");

// Status yang boleh dipilih mentor/admin saat meninjau.
const HASIL_TINJAUAN = [
  STATUS_KEGIATAN.DISETUJUI,
  STATUS_KEGIATAN.PERLU_REVISI,
  STATUS_KEGIATAN.DITOLAK,
];

function validasiTanggal(teks) {
  const tanggal = parseTanggal(teks);
  if (!tanggal) throw badRequest("Tanggal harus berformat YYYY-MM-DD dan valid.");
  return tanggal;
}

function validasiJudul(judul) {
  return wajibTeks(judul, 191, "Judul wajib diisi (maksimal 191 karakter).");
}

function validasiUraian(uraian) {
  return wajibTeks(uraian, 5000, "Uraian wajib diisi (maksimal 5000 karakter).");
}

function validasiCatatan(catatan) {
  return wajibTeks(catatan, 2000, "Catatan wajib diisi (maksimal 2000 karakter).");
}

function validasiKegiatanBaru(body) {
  return {
    judul: validasiJudul(body.judul),
    uraian: validasiUraian(body.uraian),
    tanggal: validasiTanggal(body.tanggal),
  };
}

// Hanya field yang dikirim klien yang ikut diubah.
function validasiPerubahanKegiatan(body) {
  const data = {};

  if (body.judul !== undefined) data.judul = validasiJudul(body.judul);
  if (body.uraian !== undefined) data.uraian = validasiUraian(body.uraian);
  if (body.tanggal !== undefined) data.tanggal = validasiTanggal(body.tanggal);

  if (Object.keys(data).length === 0) throw badRequest("Tidak ada data yang diubah.");
  return data;
}

function validasiTinjauan(body) {
  const { status, catatan } = body;

  if (!HASIL_TINJAUAN.includes(status)) {
    throw badRequest(`status harus salah satu dari: ${HASIL_TINJAUAN.join(", ")}.`);
  }

  // Catatan boleh kosong hanya jika disetujui. Selain itu peserta harus tahu alasannya.
  const kosong = catatan == null || (typeof catatan === "string" && !catatan.trim());
  if (status === STATUS_KEGIATAN.DISETUJUI && kosong) return { status, catatan: null };

  return { status, catatan: validasiCatatan(catatan) };
}

function angkaPositif(teks, nilaiDefault) {
  if (teks === undefined) return nilaiDefault;

  const valid = typeof teks === "string" && /^\d+$/.test(teks);
  const angka = valid ? Number(teks) : 0;

  if (!Number.isSafeInteger(angka) || angka < 1) {
    throw badRequest("page dan limit harus bilangan bulat positif.");
  }
  return angka;
}

// Query string: ?status=&pesertaId=&dari=&sampai=&page=&limit=
function validasiFilterKegiatan(query) {
  const filter = {
    page: angkaPositif(query.page, 1),
    limit: angkaPositif(query.limit, 20),
  };
  if (filter.limit > 100) throw badRequest("limit maksimal 100.");

  if (query.status !== undefined) {
    if (!Object.values(STATUS_KEGIATAN).includes(query.status)) {
      const pilihan = Object.values(STATUS_KEGIATAN).join(", ");
      throw badRequest(`status harus salah satu dari: ${pilihan}.`);
    }
    filter.status = query.status;
  }

  if (query.pesertaId !== undefined) {
    filter.pesertaId = wajibUuid(query.pesertaId, "pesertaId");
  }

  if (query.dari !== undefined) filter.dari = validasiTanggal(query.dari);
  if (query.sampai !== undefined) filter.sampai = validasiTanggal(query.sampai);
  if (filter.dari && filter.sampai && filter.dari > filter.sampai) {
    throw badRequest("dari tidak boleh lebih besar dari sampai.");
  }

  return filter;
}

module.exports = {
  validasiKegiatanBaru,
  validasiPerubahanKegiatan,
  validasiTinjauan,
  validasiCatatan,
  validasiFilterKegiatan,
};
