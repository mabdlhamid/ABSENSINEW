const prisma = require("../config/database");
const { unauthorized } = require("../utils/httpError");
const { verifikasiPassword, DUMMY_HASH } = require("../utils/password");
const { buatToken } = require("../utils/token");

function cariUser(where) {
  return prisma.user.findUnique({ where, include: { role: true } });
}

async function login(username, password) {
  const user = await cariUser({ username });

  // bcrypt tetap dijalankan walau user tidak ada, supaya waktu respons sama
  // dan penyerang tidak bisa menebak username yang terdaftar.
  const cocok = await verifikasiPassword(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !user.aktif || !cocok) {
    throw unauthorized("Username atau password salah.");
  }

  return { token: buatToken(user), user };
}

module.exports = { cariUser, login };
