const prisma = require("../config/database");
const { ROLE, NAMA_ROLE, STATUS_PESERTA, kodeRole } = require("../constants/master");
const { badRequest, notFound } = require("../utils/httpError");
const { hashPassword } = require("../utils/password");

const hubungkanRole = (role) => ({ connect: { nama: NAMA_ROLE[role] } });
const statusAktif = () => ({ connect: { nama: STATUS_PESERTA.AKTIF } });

async function pastikanMentorAktif(id) {
  const mentor = await prisma.user.findFirst({
    where: { id, aktif: true, role: { nama: NAMA_ROLE[ROLE.MENTOR_CI] } },
    select: { id: true },
  });
  if (!mentor) throw badRequest("ciUserId harus merujuk ke akun MENTOR_CI yang aktif.");
}

function daftarUser() {
  return prisma.user.findMany({ include: { role: true }, orderBy: { dibuatPada: "desc" } });
}

async function buatUser(input) {
  const { role, password, institusi, jurusan, ciUserId, ...akun } = input;

  if (ciUserId) await pastikanMentorAktif(ciUserId);

  const data = {
    ...akun,
    passwordHash: await hashPassword(password),
    role: hubungkanRole(role),
  };

  // Akun peserta langsung dibuatkan profil peserta.
  if (role === ROLE.PESERTA) {
    data.profilPeserta = {
      create: {
        institusi,
        jurusan,
        status: statusAktif(),
        ...(ciUserId ? { ci: { connect: { id: ciUserId } } } : {}),
      },
    };
  }

  return prisma.user.create({ data, include: { role: true } });
}

async function ubahUser(id, perubahan, adminId) {
  const userLama = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  if (!userLama) throw notFound("User tidak ditemukan.");

  const roleLama = kodeRole(userLama.role.nama);
  const roleBaru = perubahan.role ?? roleLama;
  const dinonaktifkan = perubahan.aktif === false;

  if (id === adminId && (dinonaktifkan || roleBaru !== ROLE.ADMIN)) {
    throw badRequest("Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri.");
  }

  const { role, password, ...data } = perubahan;
  if (password) data.passwordHash = await hashPassword(password);
  if (role) data.role = hubungkanRole(role);

  // Akun yang dijadikan peserta harus punya profil peserta.
  if (role === ROLE.PESERTA) {
    data.profilPeserta = { upsert: { create: { status: statusAktif() }, update: {} } };
  }

  const simpanUser = prisma.user.update({ where: { id }, data, include: { role: true } });

  // Mentor yang diganti role-nya atau dinonaktifkan dilepas dari peserta binaannya.
  const berhentiJadiMentor =
    roleLama === ROLE.MENTOR_CI && (roleBaru !== ROLE.MENTOR_CI || dinonaktifkan);
  if (!berhentiJadiMentor) return simpanUser;

  const lepasPeserta = prisma.peserta.updateMany({
    where: { ciUserId: id },
    data: { ciUserId: null },
  });
  const [, user] = await prisma.$transaction([lepasPeserta, simpanUser]);
  return user;
}

module.exports = { daftarUser, buatUser, ubahUser };
