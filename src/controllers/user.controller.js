const prisma = require("../config/database");
const { badRequest, notFound } = require("../utils/httpError");
const { hashPassword } = require("../utils/password");
const { isUuid } = require("../utils/uuid");
const {
  NAMA_ROLE,
  USER_SELECT,
  kodeRole,
  formatUser,
  cekRole,
  cekUsername,
  cekNama,
  cekPassword,
  cekEmail,
} = require("../utils/user");

function cekTeksOpsional(nilai, label) {
  if (nilai === undefined || nilai === null) return null;
  if (typeof nilai !== "string" || nilai.trim().length > 150) {
    throw badRequest(`${label} maksimal 150 karakter`);
  }
  return nilai.trim() || null;
}

async function cekMentor(id) {
  if (!isUuid(id)) throw badRequest("ID mentor tidak valid");

  const mentor = await prisma.user.findFirst({
    where: { id, aktif: true, role: { nama: NAMA_ROLE.MENTOR_CI } },
    select: { id: true },
  });
  if (!mentor) throw badRequest("Mentor tidak ditemukan atau tidak aktif");
}

async function daftar(req, res) {
  const users = await prisma.user.findMany({
    select: USER_SELECT,
    orderBy: { dibuatPada: "desc" },
  });
  res.json({ users: users.map(formatUser) });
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
      await cekMentor(body.ciUserId);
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
    queries.push(
      prisma.peserta.updateMany({ where: { ciUserId: id }, data: { ciUserId: null } })
    );
  }

  const [user] = await prisma.$transaction(queries);
  res.json({ user: formatUser(user) });
}

module.exports = { daftar, buat, ubah };
