/**
 * Validasi input user.
 * Setiap fungsi `validasi...` mengembalikan data yang sudah bersih, atau melempar error 400.
 */
const { ROLE } = require("../constants/master");
const { badRequest } = require("../utils/httpError");
const { wajibUuid, wajibTeks, teksOpsional } = require("./common.validator");

const POLA_USERNAME = /^[A-Za-z0-9._-]{3,20}$/;
const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validasiUsername(username) {
  if (typeof username !== "string" || !POLA_USERNAME.test(username.trim())) {
    throw badRequest(
      "Username 3–20 karakter dan hanya boleh huruf, angka, titik, garis bawah, atau strip.",
    );
  }
  return username.trim();
}

function validasiNama(nama) {
  return wajibTeks(nama, 191, "Nama wajib diisi (maksimal 191 karakter).");
}

function validasiPassword(password) {
  if (typeof password !== "string" || password.trim().length < 8) {
    throw badRequest("Password minimal 8 karakter (spasi di awal/akhir tidak dihitung).");
  }
  // bcrypt hanya membaca 72 byte pertama.
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw badRequest("Password maksimal 72 byte.");
  }
  return password;
}

function validasiRole(role) {
  if (typeof role !== "string" || !Object.hasOwn(ROLE, role)) {
    throw badRequest("Role harus ADMIN, MENTOR_CI, atau PESERTA.");
  }
  return role;
}

// null atau "" berarti email dikosongkan.
function validasiEmail(email) {
  if (email === null) return null;
  if (typeof email !== "string") throw badRequest("Email tidak valid.");

  const bersih = email.trim().toLowerCase();
  if (bersih === "") return null;

  if (bersih.length > 191 || !POLA_EMAIL.test(bersih)) {
    throw badRequest("Format email tidak valid.");
  }
  return bersih;
}

function validasiUserBaru(body) {
  const data = {
    username: validasiUsername(body.username),
    nama: validasiNama(body.nama),
    password: validasiPassword(body.password),
    role: validasiRole(body.role),
    email: validasiEmail(body.email ?? null),
    institusi: teksOpsional(body.institusi, "Institusi", 191),
    jurusan: teksOpsional(body.jurusan, "Jurusan", 191),
    ciUserId: null,
  };

  const pilihMentor = data.role === ROLE.PESERTA && body.ciUserId != null;
  if (pilihMentor) data.ciUserId = wajibUuid(body.ciUserId, "ciUserId");

  return data;
}

// Hanya field yang dikirim klien yang ikut diubah. Username tidak bisa diubah.
function validasiPerubahanUser(body) {
  const data = {};

  if (body.nama !== undefined) data.nama = validasiNama(body.nama);
  if (body.email !== undefined) data.email = validasiEmail(body.email);
  if (body.role !== undefined) data.role = validasiRole(body.role);
  if (body.password !== undefined) data.password = validasiPassword(body.password);

  if (body.aktif !== undefined) {
    if (typeof body.aktif !== "boolean") throw badRequest("aktif harus bernilai boolean.");
    data.aktif = body.aktif;
  }

  return data;
}

module.exports = {
  validasiUsername,
  validasiNama,
  validasiPassword,
  validasiEmail,
  validasiUserBaru,
  validasiPerubahanUser,
};
