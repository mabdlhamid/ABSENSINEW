const prisma = require("../config/database");
const { badRequest, unauthorized } = require("../utils/httpError");
const { verifyPassword } = require("../utils/password");
const { buatToken } = require("../utils/token");
const { USER_SELECT, formatUser } = require("../utils/user");

async function login(req, res) {
  const { username, password } = req.body ?? {};
  const cleanUsername = typeof username === "string" ? username.trim() : "";

  if (!cleanUsername || cleanUsername.length > 100 || typeof password !== "string" || !password) {
    throw badRequest("Username dan password wajib diisi");
  }

  const user = await prisma.user.findUnique({
    where: { username: cleanUsername },
    select: { ...USER_SELECT, passwordHash: true },
  });

  const cocok = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user?.aktif || !cocok) {
    throw unauthorized("Username atau password salah");
  }

  res.json({
    token: buatToken(user),
    user: formatUser(user),
  });
}

async function me(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: USER_SELECT,
  });
  if (!user?.aktif) throw unauthorized("Akun tidak aktif atau tidak ditemukan");

  res.json({ user: formatUser(user) });
}

module.exports = { login, me };
