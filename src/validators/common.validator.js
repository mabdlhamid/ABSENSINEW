/** Pemeriksaan input yang dipakai di banyak tempat. */
const { badRequest } = require("../utils/httpError");

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(nilai) {
  return typeof nilai === "string" && POLA_UUID.test(nilai);
}

function wajibUuid(nilai, namaField) {
  if (!isUuid(nilai)) throw badRequest(`${namaField} harus berupa UUID yang valid.`);
  return nilai;
}

// Teks yang tidak boleh kosong. Hasilnya sudah di-trim.
function wajibTeks(nilai, maksimal, pesan) {
  if (typeof nilai !== "string") throw badRequest(pesan);

  const teks = nilai.trim();
  if (!teks || teks.length > maksimal) throw badRequest(pesan);

  return teks;
}

// Teks yang boleh kosong. Kosong menjadi null.
function teksOpsional(nilai, namaField, maksimal) {
  if (nilai === undefined || nilai === null) return null;

  if (typeof nilai !== "string" || nilai.trim().length > maksimal) {
    throw badRequest(`${namaField} harus berupa teks (maksimal ${maksimal} karakter).`);
  }

  return nilai.trim() || null;
}

module.exports = { isUuid, wajibUuid, wajibTeks, teksOpsional };
