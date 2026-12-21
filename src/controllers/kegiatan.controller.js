const prisma = require("../config/database");
const { isUuid } = require("../utils/validasi");
const { parseTanggal, formatTanggal } = require("../utils/tanggal");
const {
  cekTanggalMagang,
  kunciPeserta,
  kunciPesertaByUser,
  pastikanHadir,
  bersihkanHadir,
} = require("../utils/kehadiran");
const { badRequest, forbidden, notFound, conflict } = require("../utils/httpError");

const semuaStatus = ["MENUNGGU", "DISETUJUI", "PERLU_REVISI", "DITOLAK"];

const SELECT_FEEDBACK = {
  id: true,
  kegiatanId: true,
  isi: true,
  dibuatPada: true,
  penulis: { select: { id: true, nama: true } },
};

const SELECT_KEGIATAN = {
  id: true,
  statusId: true,
  pesertaId: true,
  tanggal: true,
  judul: true,
  uraian: true,
  dibuatPada: true,
  diperbaruiPada: true,
  status: { select: { nama: true } },
  peserta: {
    select: {
      id: true,
      userId: true,
      tanggalMulai: true,
      tanggalSelesai: true,
      user: { select: { nama: true } },
    },
  },
  feedback: { select: SELECT_FEEDBACK, orderBy: { dibuatPada: "asc" } },
};

function bolehDilihat(user) {
  const where = { dihapusPada: null };
  if (user.role === "PESERTA") where.peserta = { userId: user.id };
  if (user.role === "MENTOR_CI") where.peserta = { ciUserId: user.id };
  return where;
}

async function cariKegiatan(req, select = SELECT_KEGIATAN, db = prisma) {
  const { id } = req.params;
  if (!isUuid(id)) throw badRequest("ID tidak valid.");

  const kegiatan = await db.kegiatan.findFirst({
    where: { id, ...bolehDilihat(req.user) },
    select,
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
    feedback: kegiatan.feedback?.map(formatFeedback),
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

  const [data, total] = await Promise.all([
    prisma.kegiatan.findMany({
      where,
      select: SELECT_KEGIATAN,
      orderBy: [{ tanggal: "desc" }, { dibuatPada: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.kegiatan.count({ where }),
  ]);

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
  const kegiatan = await prisma.$transaction(async (db) => {
    const id = await kunciPesertaByUser(db, req.user.id);
    const peserta = await db.peserta.findUnique({
      where: { id },
      select: {
        id: true,
        tanggalMulai: true,
        tanggalSelesai: true,
        status: { select: { nama: true } },
      },
    });
    if (peserta?.status.nama !== "AKTIF")
      throw forbidden("Hanya peserta aktif yang bisa mengisi kegiatan.");
    const tanggal = cekTanggalMagang(body.tanggal, peserta);
    await pastikanHadir(db, id, tanggal);
    return db.kegiatan.create({
      data: {
        judul: cekTeks(body.judul, "Judul", 191),
        uraian: cekTeks(body.uraian, "Uraian", 5000),
        tanggal,
        peserta: { connect: { id } },
        status: { connect: { nama: "MENUNGGU" } },
      },
      select: SELECT_KEGIATAN,
    });
  });

  res.status(201).json({ kegiatan: formatKegiatan(kegiatan) });
}

async function ubah(req, res) {
  const { judul, uraian, tanggal } = req.body ?? {};
  if (judul === undefined && uraian === undefined && tanggal === undefined) {
    throw badRequest("Tidak ada data yang diubah.");
  }
  const awal = await cariKegiatan(req, { pesertaId: true });
  const kegiatan = await prisma.$transaction(async (db) => {
    await kunciPeserta(db, awal.pesertaId);
    const lama = await cariKegiatan(req, SELECT_KEGIATAN, db);
    if (lama.status.nama !== "PERLU_REVISI") {
      throw conflict("Kegiatan hanya bisa diubah setelah admin meminta revisi.");
    }
    const data = {};
    if (judul !== undefined) data.judul = cekTeks(judul, "Judul", 191);
    if (uraian !== undefined) data.uraian = cekTeks(uraian, "Uraian", 5000);
    if (tanggal !== undefined) data.tanggal = cekTanggalMagang(tanggal, lama.peserta);
    const tujuan = data.tanggal || lama.tanggal;
    await pastikanHadir(db, lama.pesertaId, tujuan);
    const hasil = await db.kegiatan.update({
      where: { id: lama.id, statusId: lama.statusId, dihapusPada: null },
      data: { ...data, status: { connect: { nama: "MENUNGGU" } } },
      select: SELECT_KEGIATAN,
    });
    if (tujuan.getTime() !== lama.tanggal.getTime()) {
      await bersihkanHadir(db, lama.pesertaId, lama.tanggal);
    }
    return hasil;
  });

  res.json({ kegiatan: formatKegiatan(kegiatan) });
}

async function tinjau(req, res) {
  const { status, catatan } = req.body ?? {};
  if (!["DISETUJUI", "PERLU_REVISI", "DITOLAK"].includes(status)) {
    throw badRequest("status harus DISETUJUI, PERLU_REVISI, atau DITOLAK.");
  }
  if (status === "PERLU_REVISI" && req.user.role !== "ADMIN") {
    throw forbidden("Hanya admin yang dapat meminta revisi.");
  }
  const lama = await cariKegiatan(req, {
    id: true,
    status: { select: { nama: true } },
    statusId: true,
  });
  if (lama.status.nama !== "MENUNGGU") throw conflict("Kegiatan ini sudah ditinjau.");

  const data = { status: { connect: { nama: status } } };

  // Catatan wajib kalau tidak disetujui.
  const catatanAda = typeof catatan === "string" ? catatan.trim().length > 0 : catatan != null;

  if (status !== "DISETUJUI" || catatanAda) {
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
    select: SELECT_KEGIATAN,
  });

  res.json({ kegiatan: formatKegiatan(kegiatan) });
}

async function tambahFeedback(req, res) {
  const isi = cekTeks(req.body?.isi, "Feedback", 2000);
  const kegiatan = await cariKegiatan(req, { id: true });

  const feedback = await prisma.feedback.create({
    data: { isi, kegiatanId: kegiatan.id, ciUserId: req.user.id },
    select: SELECT_FEEDBACK,
  });

  res.status(201).json({ feedback: formatFeedback(feedback) });
}

module.exports = { daftar, detail, buat, ubah, tinjau, tambahFeedback };
