const authService = require("../services/auth.service");
const { kodeRole } = require("../constants/master");
const { unauthorized, forbidden } = require("../utils/httpError");
const { bacaToken, TokenError } = require("../utils/token");

function ambilClaims(req) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get("authorization") ?? "");
  if (!match) throw unauthorized("Token autentikasi diperlukan.");

  try {
    return bacaToken(match[1]);
  } catch (error) {
    if (error instanceof TokenError) throw unauthorized("Token tidak valid atau kedaluwarsa.");
    throw error;
  }
}

// Mengisi req.user = { id, role }.
async function autentikasi(req, _res, next) {
  const { id } = ambilClaims(req);

  // User dibaca ulang tiap request, jadi akun nonaktif langsung ditolak.
  const user = await authService.cariUser({ id });
  if (!user?.aktif) throw unauthorized("Akun tidak aktif atau tidak ditemukan.");

  const role = kodeRole(user.role.nama);
  if (!role) throw forbidden("Role akun tidak dikenali.");

  req.user = { id: user.id, role };
  next();
}

module.exports = autentikasi;
