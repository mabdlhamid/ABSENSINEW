const ZONA_WAKTU = "Asia/Makassar";
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

// "2026-12-16" -> Date (UTC tengah malam). Mengembalikan null jika tidak valid, mis. 2026-02-31.
function parseTanggal(teks) {
  if (typeof teks !== "string" || !POLA_TANGGAL.test(teks)) return null;

  const tanggal = new Date(`${teks}T00:00:00.000Z`);
  if (Number.isNaN(tanggal.getTime())) return null;
  if (formatTanggal(tanggal) !== teks) return null;

  return tanggal;
}

// Date -> "2026-12-16"
function formatTanggal(tanggal) {
  return tanggal.toISOString().slice(0, 10);
}

// Tanggal hari ini menurut zona waktu kantor, format "YYYY-MM-DD".
function tanggalHariIni() {
  return new Date().toLocaleDateString("en-CA", { timeZone: ZONA_WAKTU });
}

module.exports = { parseTanggal, formatTanggal, tanggalHariIni };
