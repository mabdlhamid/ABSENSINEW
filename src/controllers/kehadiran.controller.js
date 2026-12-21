const prisma = require("../config/database");
const { isUuid } = require("../utils/validasi");
const { parseTanggal, formatTanggal, tanggalHariIni } = require("../utils/tanggal");
const { badRequest, forbidden, notFound, conflict } = require("../utils/httpError");
const { cekTanggalMagang, kunciPeserta, kunciPesertaByUser } = require("../utils/kehadiran");

const SELECT_KEHADIRAN = {
  id: true,
  pesertaId: true,
  tanggal: true,
  alasan: true,
  catatanPenolakan: true,
  status: { select: { nama: true } },
  statusPersetujuan: { select: { nama: true } },
  peserta: { select: { id: true, userId: true, user: { select: { nama: true } } } },
};

function cakupan(user) {
  if (user.role === "PESERTA") return { userId: user.id };
  if (user.role === "MENTOR_CI") return { ciUserId: user.id };
  if (user.role === "ADMIN") return {};
  throw forbidden("Role tidak memiliki akses.");
}

function cekAlasan(alasan) {
  if (typeof alasan !== "string" || !alasan.trim() || alasan.trim().length > 2000) {
    throw badRequest("Alasan wajib diisi, maksimal 2000 karakter.");
  }
  return alasan.trim();
}

function cekJenis(status) {
  if (!["IZIN", "SAKIT"].includes(status)) throw badRequest("Status harus IZIN atau SAKIT.");
  return status;
}

function formatKehadiran(item) {
  return {
    id: item.id,
    pesertaId: item.pesertaId,
    tanggal: formatTanggal(item.tanggal),
    status: item.status.nama,
    persetujuan: item.statusPersetujuan?.nama || null,
    alasan: item.alasan,
    catatanPenolakan: item.catatanPenolakan,
    peserta: { id: item.peserta.id, userId: item.peserta.userId, nama: item.peserta.user.nama },
    kegiatan: [],
  };
}

async function daftar(req, res) {
  const bulan = tanggalHariIni().slice(0, 7);
  const dari = parseTanggal(req.query.dari ?? `${bulan}-01`);
  const akhirBulan = new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 0));
  const sampai = parseTanggal(req.query.sampai ?? formatTanggal(akhirBulan));
  if (!dari || !sampai || dari > sampai || sampai - dari > 366 * 86400000) {
    throw badRequest("Rentang tanggal tidak valid atau melebihi 366 hari.");
  }
  const peserta = cakupan(req.user);
  const [hadir, kegiatan] = await Promise.all([
    prisma.kehadiran.findMany({
      where: { peserta, tanggal: { gte: dari, lte: sampai } },
      select: SELECT_KEHADIRAN,
    }),
    prisma.kegiatan.findMany({
      where: { peserta: { ...peserta }, tanggal: { gte: dari, lte: sampai }, dihapusPada: null },
      select: {
        id: true,
        pesertaId: true,
        tanggal: true,
        judul: true,
        status: { select: { nama: true } },
        peserta: { select: { id: true, userId: true, user: { select: { nama: true } } } },
      },
    }),
  ]);
  const rows = new Map();
  const kunci = (id, tanggal) => `${id}:${formatTanggal(tanggal)}`;
  for (const item of hadir) rows.set(kunci(item.pesertaId, item.tanggal), formatKehadiran(item));
  for (const item of kegiatan) {
    const key = kunci(item.pesertaId, item.tanggal);
    if (!rows.has(key)) {
      // Laporan lama yang belum memiliki baris kehadiran tetap terlihat sebagai hadir.
      rows.set(key, formatKehadiran({ ...item, id: null, status: { nama: "HADIR" } }));
    }
    rows.get(key).kegiatan.push({ id: item.id, judul: item.judul, status: item.status.nama });
  }
  const data = [...rows.values()].sort(
    (a, b) => b.tanggal.localeCompare(a.tanggal) || a.peserta.nama.localeCompare(b.peserta.nama),
  );
  res.json({ data });
}

async function cari(db, id, user) {
  if (!isUuid(id)) throw badRequest("ID kehadiran tidak valid.");
  const item = await db.kehadiran.findFirst({
    where: { id, peserta: cakupan(user) },
    select: SELECT_KEHADIRAN,
  });
  if (!item) throw notFound("Kehadiran tidak ditemukan.");
  return item;
}

async function buat(req, res) {
  const { tanggal, status, alasan } = req.body ?? {};
  cekJenis(status);
  const isi = cekAlasan(alasan);
  const hasil = await prisma.$transaction(async (db) => {
    const pesertaId = await kunciPesertaByUser(db, req.user.id);
    const peserta = await db.peserta.findUnique({
      where: { id: pesertaId },
      select: { tanggalMulai: true, tanggalSelesai: true, status: { select: { nama: true } } },
    });
    if (peserta.status.nama !== "AKTIF") throw forbidden("Peserta tidak aktif.");
    const hari = cekTanggalMagang(tanggal, peserta);
    const ada = await db.kehadiran.findUnique({
      where: { pesertaId_tanggal: { pesertaId, tanggal: hari } },
      select: { id: true },
    });
    const adaKegiatan = await db.kegiatan.count({
      where: { pesertaId, tanggal: hari, dihapusPada: null },
    });
    if (ada || adaKegiatan) throw conflict("Tanggal ini sudah memiliki kehadiran atau kegiatan.");
    return db.kehadiran.create({
      data: {
        peserta: { connect: { id: pesertaId } },
        tanggal: hari,
        alasan: isi,
        status: { connect: { nama: status } },
        statusPersetujuan: { connect: { nama: "MENUNGGU" } },
      },
      select: SELECT_KEHADIRAN,
    });
  });
  res.status(201).json({ kehadiran: formatKehadiran(hasil) });
}

async function ubah(req, res) {
  const { status, alasan } = req.body ?? {};
  cekJenis(status);
  const isi = cekAlasan(alasan);
  const awal = await cari(prisma, req.params.id, req.user);
  const hasil = await prisma.$transaction(async (db) => {
    await kunciPeserta(db, awal.pesertaId);
    const item = await cari(db, req.params.id, req.user);
    if (
      !["IZIN", "SAKIT"].includes(item.status.nama) ||
      item.statusPersetujuan?.nama !== "PERLU_REVISI"
    ) {
      throw conflict("Pengajuan hanya bisa diubah setelah admin meminta revisi.");
    }
    return db.kehadiran.update({
      where: { id: item.id },
      data: {
        alasan: isi,
        status: { connect: { nama: status } },
        statusPersetujuan: { connect: { nama: "MENUNGGU" } },
        ci: { disconnect: true },
        disetujuiPada: null,
        catatanPenolakan: null,
      },
      select: SELECT_KEHADIRAN,
    });
  });
  res.json({ kehadiran: formatKehadiran(hasil) });
}

async function tinjau(req, res) {
  const { status, catatan } = req.body ?? {};
  if (!["DISETUJUI", "PERLU_REVISI", "DITOLAK"].includes(status)) {
    throw badRequest("Persetujuan harus DISETUJUI, PERLU_REVISI, atau DITOLAK.");
  }
  if (status === "PERLU_REVISI" && req.user.role !== "ADMIN") {
    throw forbidden("Hanya admin yang dapat meminta revisi.");
  }
  const alasan = status !== "DISETUJUI" ? cekAlasan(catatan) : null;
  const awal = await cari(prisma, req.params.id, req.user);
  const hasil = await prisma.$transaction(async (db) => {
    await kunciPeserta(db, awal.pesertaId);
    const item = await cari(db, req.params.id, req.user);
    if (
      !["IZIN", "SAKIT"].includes(item.status.nama) ||
      item.statusPersetujuan?.nama !== "MENUNGGU"
    ) {
      throw conflict("Pengajuan ini tidak sedang menunggu persetujuan.");
    }
    return db.kehadiran.update({
      where: { id: item.id },
      data: {
        statusPersetujuan: { connect: { nama: status } },
        ci: { connect: { id: req.user.id } },
        disetujuiPada: new Date(),
        catatanPenolakan: alasan,
      },
      select: SELECT_KEHADIRAN,
    });
  });
  res.json({ kehadiran: formatKehadiran(hasil) });
}

module.exports = { daftar, buat, ubah, tinjau };
