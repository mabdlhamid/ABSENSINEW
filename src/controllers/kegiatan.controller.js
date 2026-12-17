const prisma = require("../config/database");
const { isUuid } = require("../utils/uuid");
const { parseTanggal, formatTanggal, tanggalHariIni } = require("../utils/tanggal");
const { badRequest, forbidden, notFound, conflict } = require("../utils/httpError");

const semuaStatus = ["MENUNGGU", "DISETUJUI", "PERLU_REVISI", "DITOLAK"];

const relasi = {
  status: true,
  peserta: { include: { user: true } },
};

const relasiDetail = {
  ...relasi,
  feedback: { include: { penulis: true }, orderBy: { dibuatPada: "asc" } },
};

function bolehDilihat(user) {
  const where = { dihapusPada: null };
  if (user.role === "PESERTA") where.peserta = { userId: user.id };
  if (user.role === "MENTOR_CI") where.peserta = { ciUserId: user.id };
  return where;
}

async function cariKegiatan(req) {
  const { id } = req.params;
  if (!isUuid(id)) throw badRequest("ID tidak valid.");

  const kegiatan = await prisma.kegiatan.findFirst({
    where: { id, ...bolehDilihat(req.user) },
    include: relasiDetail,
  });
  if (!kegiatan) throw notFound("Kegiatan tidak ditemukan.");

  return kegiatan;
}

function formatFeedback(feedback) {
  return {
    id: feedback.id,
    kegiatanId: feedback.kegiatanId,
    isi: feedback.isi,
    penulis: feedback.penulis && { id: feedback.penulis.id, nama: feedback.penulis.nama },
    dibuatPada: feedback.dibuatPada,
  };
}

function formatKegiatan(kegiatan) {
  return {
    id: kegiatan.id,
    pesertaId: kegiatan.pesertaId,
    tanggal: formatTanggal(kegiatan.tanggal),
    judul: kegiatan.judul,
    uraian: kegiatan.uraian,
    status: kegiatan.status.nama,
    peserta: {
      id: kegiatan.peserta.id,
      userId: kegiatan.peserta.userId,
      nama: kegiatan.peserta.user.nama,
    },
    feedback: kegiatan.feedback?.map(formatFeedback), // hanya di detail
    dibuatPada: kegiatan.dibuatPada,
    diperbaruiPada: kegiatan.diperbaruiPada,
  };
}

function cekTeks(nilai, nama, maksimal) {
  if (typeof nilai !== "string" || !nilai.trim() || nilai.trim().length > maksimal) {
    throw badRequest(`${nama} wajib diisi (maksimal ${maksimal} karakter).`);
  }
  return nilai.trim();
}

function cekTanggal(nilai, peserta) {
  const tanggal = parseTanggal(nilai);
  if (!tanggal) throw badRequest("Tanggal harus berformat YYYY-MM-DD.");

  const { tanggalMulai, tanggalSelesai } = peserta;
  if (nilai > tanggalHariIni()) throw badRequest("Tanggal tidak boleh di masa depan.");
  if (tanggalMulai && tanggal < tanggalMulai) throw badRequest("Tanggal sebelum mulai magang.");
  if (tanggalSelesai && tanggal > tanggalSelesai)
    throw badRequest("Tanggal setelah selesai magang.");

  return tanggal;
}

async function daftar(req, res) {
  const { status, pesertaId, dari, sampai } = req.query;
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 20);
  const where = bolehDilihat(req.user);

  if (!Number.isInteger(page) || page < 1) throw badRequest("page tidak valid.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw badRequest("limit harus 1-100.");

  if (status !== undefined) {
    if (!semuaStatus.includes(status)) throw badRequest("status tidak valid.");
    where.status = { nama: status };
  }

  if (pesertaId !== undefined) {
    if (!isUuid(pesertaId)) throw badRequest("pesertaId tidak valid.");
    where.pesertaId = pesertaId;
  }

  if (dari !== undefined || sampai !== undefined) {
    const awal = dari === undefined ? undefined : parseTanggal(dari);
    const akhir = sampai === undefined ? undefined : parseTanggal(sampai);
    if (awal === null || akhir === null) throw badRequest("Format tanggal harus YYYY-MM-DD.");
    if (awal && akhir && awal > akhir) throw badRequest("dari tidak boleh lebih dari sampai.");
    where.tanggal = { gte: awal, lte: akhir };
  }

  const data = await prisma.kegiatan.findMany({
    where,
    include: relasi,
    orderBy: [{ tanggal: "desc" }, { dibuatPada: "desc" }],
    skip: (page - 1) * limit,
    take: limit,
  });
  const total = await prisma.kegiatan.count({ where });

  res.json({
    data: data.map(formatKegiatan),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

async function detail(req, res) {
  const kegiatan = await cariKegiatan(req);
  res.json({ kegiatan: formatKegiatan(kegiatan) });
}

async function buat(req, res) {
  const body = req.body ?? {};

  const peserta = await prisma.peserta.findUnique({
    where: { userId: req.user.id },
    include: { status: true },
  });
  if (peserta?.status.nama !== "AKTIF") {
    throw forbidden("Hanya peserta aktif yang bisa mengisi kegiatan.");
  }

  const kegiatan = await prisma.kegiatan.create({
    data: {
      judul: cekTeks(body.judul, "Judul", 191),
      uraian: cekTeks(body.uraian, "Uraian", 5000),
      tanggal: cekTanggal(body.tanggal, peserta),
      peserta: { connect: { id: peserta.id } },
      status: { connect: { nama: "MENUNGGU" } },
    },
    include: relasi,
  });

  res.status(201).json({ kegiatan: formatKegiatan(kegiatan) });
}

async function ubah(req, res) {
  const lama = await cariKegiatan(req);
  if (!["MENUNGGU", "PERLU_REVISI"].includes(lama.status.nama)) {
    throw conflict("Kegiatan ini sudah tidak bisa diubah.");
  }

  const { judul, uraian, tanggal } = req.body ?? {};
  const data = {};
  if (judul !== undefined) data.judul = cekTeks(judul, "Judul", 191);
  if (uraian !== undefined) data.uraian = cekTeks(uraian, "Uraian", 5000);
  if (tanggal !== undefined) data.tanggal = cekTanggal(tanggal, lama.peserta);
  if (Object.keys(data).length === 0) throw badRequest("Tidak ada data yang diubah.");

  const kegiatan = await prisma.kegiatan.update({
    // statusId ikut dicek, supaya gagal kalau mentor baru saja mengubah statusnya.
    where: { id: lama.id, statusId: lama.statusId, dihapusPada: null },
    data: { ...data, status: { connect: { nama: "MENUNGGU" } } },
    include: relasiDetail,
  });

  res.json({ kegiatan: formatKegiatan(kegiatan) });
}

async function hapus(req, res) {
  const kegiatan = await cariKegiatan(req);
  if (kegiatan.status.nama !== "MENUNGGU") {
    throw conflict("Hanya kegiatan berstatus MENUNGGU yang bisa dihapus.");
  }

  // Soft delete: datanya tetap ada di database.
  await prisma.kegiatan.update({
    where: { id: kegiatan.id, statusId: kegiatan.statusId, dihapusPada: null },
    data: { dihapusPada: new Date() },
  });

  res.status(204).end();
}

async function tinjau(req, res) {
  const { status, catatan } = req.body ?? {};
  if (!["DISETUJUI", "PERLU_REVISI", "DITOLAK"].includes(status)) {
    throw badRequest("status harus DISETUJUI, PERLU_REVISI, atau DITOLAK.");
  }

  const lama = await cariKegiatan(req);
  if (lama.status.nama !== "MENUNGGU") throw conflict("Kegiatan ini sudah ditinjau.");

  const data = { status: { connect: { nama: status } } };

  // Catatan wajib kalau tidak disetujui.
  if (status !== "DISETUJUI" || catatan) {
    data.feedback = {
      create: {
        isi: cekTeks(catatan, "Catatan", 2000),
        penulis: { connect: { id: req.user.id } },
      },
    };
  }

  const kegiatan = await prisma.kegiatan.update({
    where: { id: lama.id, statusId: lama.statusId, dihapusPada: null },
    data,
    include: relasiDetail,
  });

  res.json({ kegiatan: formatKegiatan(kegiatan) });
}

async function tambahFeedback(req, res) {
  const isi = cekTeks(req.body?.isi, "Feedback", 2000);
  const kegiatan = await cariKegiatan(req);

  const feedback = await prisma.feedback.create({
    data: { isi, kegiatanId: kegiatan.id, ciUserId: req.user.id },
    include: { penulis: true },
  });

  res.status(201).json({ feedback: formatFeedback(feedback) });
}

module.exports = { daftar, detail, buat, ubah, hapus, tinjau, tambahFeedback };