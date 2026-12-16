const authService = require("../services/auth.service");
const { userResponse } = require("../responses/user.response");
const { badRequest, unauthorized } = require("../utils/httpError");

async function login(req, res) {
  const { username, password } = req.body ?? {};

  const nama = typeof username === "string" ? username.trim() : "";
  if (!nama || nama.length > 100 || typeof password !== "string") {
    throw badRequest("Username dan password wajib diisi.");
  }

  const { token, user } = await authService.login(nama, password);
  res.json({ token, user: userResponse(user) });
}

async function me(req, res) {
  const user = await authService.cariUser({ id: req.user.id });
  if (!user?.aktif) throw unauthorized("Sesi tidak berlaku.");

  res.json({ user: userResponse(user) });
}

module.exports = { login, me };
