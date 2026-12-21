const ZONA_WAKTU = "Asia/Makassar";
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

function parseTanggal(teks) {
  if (typeof teks !== "string" || !POLA_TANGGAL.test(teks)) return null;

  const tanggal = new Date(`${teks}T00:00:00.000Z`);
  if (Number.isNaN(tanggal.getTime())) return null;
  if (formatTanggal(tanggal) !== teks) return null;

  return tanggal;
}

function formatTanggal(tanggal) {
  return tanggal.toISOString().slice(0, 10);
}

function tanggalHariIni() {
  const bagian = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_WAKTU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const nilai = Object.fromEntries(bagian.map(({ type, value }) => [type, value]));
  return `${nilai.year}-${nilai.month}-${nilai.day}`;
}
function geserBulan(tahun, bulanIndex, hariAwal, tambahBulan) {
  const awalBulan = new Date(Date.UTC(tahun, bulanIndex + tambahBulan, 1));
  const tahunTarget = awalBulan.getUTCFullYear();
  const bulanTarget = awalBulan.getUTCMonth();
  const hariTerakhir = new Date(Date.UTC(tahunTarget, bulanTarget + 1, 0)).getUTCDate();
  return new Date(Date.UTC(tahunTarget, bulanTarget, Math.min(hariAwal, hariTerakhir)));
}

function buatPeriodeMagang(tanggalMulai, tanggalSelesai, maksPeriode = 60) {
  if (!tanggalMulai || !tanggalSelesai || tanggalMulai > tanggalSelesai) return [];

  const tahun = tanggalMulai.getUTCFullYear();
  const bulan = tanggalMulai.getUTCMonth();
  const hariAwal = tanggalMulai.getUTCDate();

  const daftar = [];
  for (let i = 0; i < maksPeriode; i++) {
    const awal = geserBulan(tahun, bulan, hariAwal, i);
    if (awal > tanggalSelesai) break;

    const berikutnya = geserBulan(tahun, bulan, hariAwal, i + 1);
    const akhirPenuh = new Date(berikutnya.getTime() - 86_400_000); // H-1 agar tidak tumpang tindih
    const akhir = akhirPenuh < tanggalSelesai ? akhirPenuh : tanggalSelesai;

    daftar.push({
      periode: i + 1,
      mulai: formatTanggal(awal),
      selesai: formatTanggal(akhir),
    });
  }

  return daftar;
}

module.exports = { parseTanggal, formatTanggal, tanggalHariIni, buatPeriodeMagang };
