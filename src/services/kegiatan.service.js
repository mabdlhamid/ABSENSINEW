/**
 * Aturan bisnis kegiatan.
 *
 * Alur status:
 *   MENUNGGU ──tinjau──> DISETUJUI | DITOLAK | PERLU_REVISI
 *   PERLU_REVISI ──diedit peserta──> MENUNGGU
 *
 * Soft delete: kegiatan tidak pernah dihapus dari database, hanya diisi `dihapusPada`.
 * Semua pencarian WAJIB memakai filterAkses() agar data terhapus tidak ikut muncul.
 */
const prisma = require("../config/database");
const { ROLE, STATUS_KEGIATAN, STATUS_PESERTA } = require("../constants/master");
const { badRequest, forbidden, notFound, conflict } = require("../utils/httpError");
const { formatTanggal, tanggalHariIni } = require("../utils/tanggal");

const STATUS_BOLEH_DIUBAH = [STATUS_KEGIATAN.MENUNGGU, STATUS_KEGIATAN.PERLU_REVISI];

const PENULIS = { select: { id: true, nama: true } };

const RELASI_DAFTAR = {
  status: true,
  peserta: { include: { user: { select: { nama: true } } } },
};

const RELASI_DETAIL = {
  ...RELASI_DAFTAR,
  feedback: { orderBy: { dibuatPada: "asc" }, include: { penulis: PENULIS } },
};

// ---------- Fungsi bantu ----------

// Data yang boleh disentuh seorang user:
//   ADMIN     : semua kegiatan
//   MENTOR_CI : kegiatan peserta binaannya
//   PESERTA   : kegiatan miliknya sendiri
function filterAkses(user) {
  const filter = { dihapusPada: null };

  if (user.role === ROLE.ADMIN) return filter;
  if (user.role === ROLE.MENTOR_CI) return { ...filter, peserta: { ciUserId: user.id } };
  return { ...filter, peserta: { userId: user.id } };
}

// Di luar hak akses dianggap tidak ada (404), agar keberadaan data tidak bocor.
async function cariKegiatan(id, user, include = RELASI_DAFTAR) {
  const kegiatan = await prisma.kegiatan.findFirst({
    where: { id, ...filterAkses(user) },
    include,
  });
  if (!kegiatan) throw notFound("Kegiatan tidak ditemukan.");
  return kegiatan;
}

async function idStatus(nama) {
  const status = await prisma.statusKegiatan.findUnique({ where: { nama } });
  if (!status) throw new Error(`Status "${nama}" tidak ada di tabel status_kegiatan.`);
  return status.id;
}

// Menyimpan perubahan HANYA jika kegiatan belum berubah sejak dibaca.
// Mencegah, misalnya, peserta mengedit kegiatan yang baru saja disetujui mentor.
async function ubahJikaBelumBerubah(db, kegiatan, data) {
  const { count } = await db.kegiatan.updateMany({
    where: { id: kegiatan.id, statusId: kegiatan.statusId, dihapusPada: null },
    data,
  });
  if (count === 0) throw conflict("Data kegiatan baru saja berubah, muat ulang data.");
}

function periksaTanggal(tanggal, peserta) {
  const teks = formatTanggal(tanggal);
  const { tanggalMulai, tanggalSelesai } = peserta;

  if (teks > tanggalHariIni()) {
    throw badRequest("Tanggal kegiatan tidak boleh di masa depan.");
  }
  if (tanggalMulai && teks < formatTanggal(tanggalMulai)) {
    throw badRequest("Tanggal kegiatan sebelum tanggal mulai magang.");
  }
  if (tanggalSelesai && teks > formatTanggal(tanggalSelesai)) {
    throw badRequest("Tanggal kegiatan setelah tanggal selesai magang.");
  }
}

// ---------- Dipakai controller ----------

async function daftarKegiatan(user, filter) {
  const { page, limit, status, pesertaId, dari, sampai } = filter;

  const where = filterAkses(user);
  if (status) where.status = { nama: status };
  if (pesertaId) where.pesertaId = pesertaId;
  if (dari || sampai) where.tanggal = { gte: dari, lte: sampai };

  const [items, total] = await prisma.$transaction([
    prisma.kegiatan.findMany({
      where,
      include: RELASI_DAFTAR,
      orderBy: [{ tanggal: "desc" }, { dibuatPada: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.kegiatan.count({ where }),
  ]);

  const meta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  return { items, meta };
}

function detailKegiatan(user, id) {
  return cariKegiatan(id, user, RELASI_DETAIL);
}

async function buatKegiatan(user, input) {
  const peserta = await prisma.peserta.findUnique({
    where: { userId: user.id },
    include: { status: true },
  });

  if (!peserta) throw forbidden("Akun ini belum memiliki profil peserta.");
  if (peserta.status.nama !== STATUS_PESERTA.AKTIF) {
    throw forbidden("Hanya peserta berstatus AKTIF yang dapat mengisi kegiatan.");
  }
  periksaTanggal(input.tanggal, peserta);

  return prisma.kegiatan.create({
    data: {
      ...input,
      peserta: { connect: { id: peserta.id } },
      status: { connect: { nama: STATUS_KEGIATAN.MENUNGGU } },
    },
    include: RELASI_DAFTAR,
  });
}

async function ubahKegiatan(user, id, perubahan) {
  const kegiatan = await cariKegiatan(id, user);

  if (!STATUS_BOLEH_DIUBAH.includes(kegiatan.status.nama)) {
    throw conflict(`Kegiatan berstatus ${kegiatan.status.nama} tidak dapat diubah.`);
  }
  if (perubahan.tanggal) periksaTanggal(perubahan.tanggal, kegiatan.peserta);

  // Kegiatan yang diedit otomatis diajukan ulang untuk ditinjau.
  await ubahJikaBelumBerubah(prisma, kegiatan, {
    ...perubahan,
    statusId: await idStatus(STATUS_KEGIATAN.MENUNGGU),
  });

  return cariKegiatan(id, user, RELASI_DETAIL);
}

async function hapusKegiatan(user, id) {
  const kegiatan = await cariKegiatan(id, user);

  if (kegiatan.status.nama !== STATUS_KEGIATAN.MENUNGGU) {
    throw conflict("Hanya kegiatan berstatus MENUNGGU yang dapat dihapus.");
  }

  await ubahJikaBelumBerubah(prisma, kegiatan, { dihapusPada: new Date() });
}

async function tinjauKegiatan(user, id, { status, catatan }) {
  const kegiatan = await cariKegiatan(id, user);

  if (kegiatan.status.nama !== STATUS_KEGIATAN.MENUNGGU) {
    throw conflict("Hanya kegiatan berstatus MENUNGGU yang dapat ditinjau.");
  }
  const statusId = await idStatus(status);

  // Perubahan status dan catatan disimpan sekaligus, atau tidak sama sekali.
  await prisma.$transaction(async (tx) => {
    await ubahJikaBelumBerubah(tx, kegiatan, { statusId });

    if (catatan) {
      await tx.feedback.create({ data: { kegiatanId: id, ciUserId: user.id, isi: catatan } });
    }
  });

  return cariKegiatan(id, user, RELASI_DETAIL);
}

async function tambahFeedback(user, id, isi) {
  await cariKegiatan(id, user);

  return prisma.feedback.create({
    data: { kegiatanId: id, ciUserId: user.id, isi },
    include: { penulis: PENULIS },
  });
}

module.exports = {
  daftarKegiatan,
  detailKegiatan,
  buatKegiatan,
  ubahKegiatan,
  hapusKegiatan,
  tinjauKegiatan,
  tambahFeedback,
};
