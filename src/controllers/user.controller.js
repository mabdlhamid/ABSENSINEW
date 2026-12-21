const prisma = require("../config/database");
const { badRequest, notFound, conflict } = require("../utils/httpError");
const { hashPassword } = require("../utils/password");
const { parseTanggal, formatTanggal, buatPeriodeMagang } = require("../utils/tanggal");
const { kunciPesertaByUser } = require("../utils/kehadiran");
const {
  NAMA_ROLE,
  isUuid,
  USER_SELECT,
  kodeRole,
  formatUser,
  cekRole,
  cekUsername,
  cekNama,
  cekPassword,
  cekEmail,
} = require("../utils/validasi");

const SELECT_PENGATURAN = {
  id: true,
  userId: true,
  ciUserId: true,
  tanggalMulai: true,
  tanggalSelesai: true,
};

async function cekMentor(id, db) {
  if (!isUuid(id)) throw badRequest("ID mentor tidak valid");
  const mentor = await db.user.findFirst({
    where: { id, aktif: true, role: { nama: NAMA_ROLE.MENTOR_CI } },
    select: { id: true },
  });
  if (!mentor) throw badRequest("Mentor tidak ditemukan atau tidak aktif");
}

function formatPengaturan(peserta) {
  if (!peserta) return null;
  const { id, userId, ciUserId, tanggalMulai, tanggalSelesai } = peserta;
  return {
    id,
    userId,
    ciUserId,
    tanggalMulai: tanggalMulai ? formatTanggal(tanggalMulai) : null,
    tanggalSelesai: tanggalSelesai ? formatTanggal(tanggalSelesai) : null,
    periode: buatPeriodeMagang(tanggalMulai, tanggalSelesai),
  };
}

function cekTeksOpsional(nilai, label) {
  if (nilai === undefined || nilai === null) return null;
  if (typeof nilai !== "string" || nilai.trim().length > 150) {
    throw badRequest(`${label} maksimal 150 karakter`);
  }
  return nilai.trim() || null;
}

async function daftar(req, res) {
  const users = await prisma.user.findMany({
    select: { ...USER_SELECT, profilPeserta: { select: SELECT_PENGATURAN } },
    orderBy: { dibuatPada: "desc" },
  });
  res.json({
    users: users.map((user) => ({
      ...formatUser(user),
      pengaturanMagang: formatPengaturan(user.profilPeserta),
    })),
  });
}

async function buat(req, res) {
  const body = req.body ?? {};
  const role = cekRole(body.role);

  const data = {
    username: cekUsername(body.username),
    nama: cekNama(body.nama),
    email: cekEmail(body.email),
    passwordHash: await hashPassword(cekPassword(body.password)),
    role: { connect: { nama: NAMA_ROLE[role] } },
  };

  if (role === "PESERTA") {
    const profil = {
      institusi: cekTeksOpsional(body.institusi, "Institusi"),
      jurusan: cekTeksOpsional(body.jurusan, "Jurusan"),
      status: { connect: { nama: "AKTIF" } },
    };
    if (body.ciUserId) {
      await cekMentor(body.ciUserId, prisma);
      profil.ci = { connect: { id: body.ciUserId } };
    }
    data.profilPeserta = { create: profil };
  }

  const user = await prisma.user.create({ data, select: USER_SELECT });
  res.status(201).json({ user: formatUser(user) });
}

async function ubah(req, res) {
  const { id } = req.params;
  if (!isUuid(id)) throw badRequest("ID user tidak valid");

  const lama = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: { select: { nama: true } } },
  });
  if (!lama) throw notFound("User tidak ditemukan");

  const roleLama = kodeRole(lama.role.nama);
  const { nama, email, password, role, aktif } = req.body ?? {};
  const roleBaru = role === undefined ? roleLama : cekRole(role);

  if (aktif !== undefined && typeof aktif !== "boolean") {
    throw badRequest("aktif harus boolean");
  }
  if (id === req.user.id && (aktif === false || roleBaru !== "ADMIN")) {
    throw badRequest("Admin tidak bisa menonaktifkan atau menurunkan role sendiri");
  }

  const data = {};
  if (aktif !== undefined) data.aktif = aktif;
  if (nama !== undefined) data.nama = cekNama(nama);
  if (email !== undefined) data.email = cekEmail(email);
  if (password !== undefined) data.passwordHash = await hashPassword(cekPassword(password));
  if (role !== undefined) data.role = { connect: { nama: NAMA_ROLE[roleBaru] } };

  if (role === "PESERTA") {
    data.profilPeserta = {
      upsert: {
        create: { status: { connect: { nama: "AKTIF" } } },
        update: {},
      },
    };
  }

  if (Object.keys(data).length === 0) {
    throw badRequest("Tidak ada data yang diubah");
  }

  const queries = [prisma.user.update({ where: { id }, data, select: USER_SELECT })];

  // Lepas peserta binaan jika mentor turun role atau dinonaktifkan
  if (roleLama === "MENTOR_CI" && (roleBaru !== "MENTOR_CI" || aktif === false)) {
    queries.push(prisma.peserta.updateMany({ where: { ciUserId: id }, data: { ciUserId: null } }));
  }
  if (roleLama === "PESERTA" && roleBaru !== "PESERTA") {
    queries.push(prisma.peserta.updateMany({ where: { userId: id }, data: { ciUserId: null } }));
  }

  const [user] = await prisma.$transaction(queries);
  res.json({ user: formatUser(user) });
}

// Pengaturan mentor dan kalender peserta.
async function cariPeserta(id, db) {
  if (!isUuid(id)) throw badRequest("ID akun tidak valid");
  const user = await db.user.findUnique({
    where: { id },
    select: { role: { select: { nama: true } }, profilPeserta: { select: SELECT_PENGATURAN } },
  });
  if (!user || user.role.nama !== NAMA_ROLE.PESERTA || !user.profilPeserta) {
    throw notFound("Akun peserta tidak ditemukan");
  }
  return user.profilPeserta;
}

async function detailMagang(req, res) {
  const peserta = await cariPeserta(req.params.id, prisma);
  res.json({ pengaturanMagang: formatPengaturan(peserta) });
}

async function ubahMagang(req, res) {
  const body = req.body ?? {};
  const adaMentor = Object.hasOwn(body, "ciUserId");
  const adaTanggal = Object.hasOwn(body, "tanggalMulai") || Object.hasOwn(body, "tanggalSelesai");
  if (!adaMentor && !adaTanggal) throw badRequest("Pengaturan magang wajib diisi");

  const peserta = await prisma.$transaction(async (db) => {
    if (!isUuid(req.params.id)) throw badRequest("ID akun tidak valid");
    await kunciPesertaByUser(db, req.params.id);
    const lama = await cariPeserta(req.params.id, db);
    const data = {};
    if (adaMentor) {
      if (body.ciUserId !== null) await cekMentor(body.ciUserId, db);
      data.ciUserId = body.ciUserId;
    }
    if (adaTanggal) {
      const mulai = Object.hasOwn(body, "tanggalMulai")
        ? parseTanggal(body.tanggalMulai)
        : lama.tanggalMulai;
      const selesai = Object.hasOwn(body, "tanggalSelesai")
        ? parseTanggal(body.tanggalSelesai)
        : lama.tanggalSelesai;
      if (!mulai || !selesai)
        throw badRequest("Tanggal mulai dan selesai wajib berformat YYYY-MM-DD");
      if (mulai > selesai) throw badRequest("Tanggal selesai tidak boleh sebelum tanggal mulai");
      const periode = buatPeriodeMagang(mulai, selesai);
      if (!periode.length || periode.at(-1).selesai !== formatTanggal(selesai)) {
        throw badRequest("Periode magang maksimal 60 bulan");
      }
      const luarRentang = {
        pesertaId: lama.id,
        OR: [{ tanggal: { lt: mulai } }, { tanggal: { gt: selesai } }],
      };
      const [kegiatanDiLuar, kehadiranDiLuar] = await Promise.all([
        db.kegiatan.count({ where: { ...luarRentang, dihapusPada: null } }),
        db.kehadiran.count({ where: luarRentang }),
      ]);
      if (kegiatanDiLuar || kehadiranDiLuar)
        throw conflict("Ada kegiatan atau kehadiran di luar rentang tanggal tersebut");
      data.tanggalMulai = mulai;
      data.tanggalSelesai = selesai;
    }
    return db.peserta.update({ where: { id: lama.id }, data, select: SELECT_PENGATURAN });
  });
  res.json({ pengaturanMagang: formatPengaturan(peserta) });
}

module.exports = { daftar, buat, ubah, detailMagang, ubahMagang };
