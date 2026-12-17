const prisma = require("../config/database");
const { unauthorized } = require("../utils/httpError");
const { bacaToken, TokenError } = require("../utils/token");
const { kodeRole } = require("../utils/user");

async function autentikasi(req, res, next) {
  const header = (req.headers.authorization || "").trim();
  const [scheme, token, extra] = header.split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token || extra) {
    throw unauthorized("Token autentikasi diperlukan");
  }

  let id;
  try {
    id = bacaToken(token).id;
  } catch (err) {
    if (err instanceof TokenError) {
      throw unauthorized("Token tidak valid atau kedaluwarsa");
    }
    throw err;
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      aktif: true,
      role: { select: { nama: true } },
    },
  });
  if (!user?.aktif || !user.role) {
    throw unauthorized("Akun tidak aktif atau tidak ditemukan");
  }

  req.user = { id: user.id, role: kodeRole(user.role.nama) };
  next();
}

module.exports = autentikasi;
