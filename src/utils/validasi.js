const { badRequest } = require("./httpError");

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(nilai) {
  return typeof nilai === "string" && POLA_UUID.test(nilai);
}

const NAMA_ROLE = {
  ADMIN: "Admin",
  MENTOR_CI: "Mentor CI",
  PESERTA: "Peserta",
};
const DAFTAR_ROLE = Object.keys(NAMA_ROLE);

const USER_SELECT = {
  id: true,
  username: true,
  nama: true,
  email: true,
  roleId: true,
  aktif: true,
  role: { select: { nama: true } },
};

function kodeRole(namaRole) {
  return DAFTAR_ROLE.find((kode) => NAMA_ROLE[kode] === namaRole);
}

function formatUser(user) {
  return {
    id: user.id,
    username: user.username,
    nama: user.nama,
    email: user.email,
    role: kodeRole(user.role.nama),
    roleId: user.roleId,
    roleName: user.role.nama,
    aktif: user.aktif,
  };
}

function cekRole(role) {
  if (!DAFTAR_ROLE.includes(role)) {
    throw badRequest("Role harus ADMIN, MENTOR_CI, atau PESERTA");
  }
  return role;
}

function cekUsername(username) {
  const nilai = typeof username === "string" ? username.trim() : "";
  if (!/^[A-Za-z0-9._-]{3,20}$/.test(nilai)) {
    throw badRequest("Username 3-20 karakter: huruf, angka, titik, underscore, atau strip");
  }
  return nilai;
}

function cekNama(nama) {
  const nilai = typeof nama === "string" ? nama.trim() : "";
  if (!nilai || nilai.length > 150) {
    throw badRequest("Nama wajib diisi (maksimal 150 karakter)");
  }
  return nilai;
}

function cekPassword(password) {
  if (typeof password !== "string" || password.trim().length < 8) {
    throw badRequest("Password minimal 8 karakter");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw badRequest("Password terlalu panjang (maksimal 72 byte)");
  }
  return password;
}

function cekEmail(email) {
  if (email === undefined || email === null || email === "") return null;
  if (typeof email !== "string") throw badRequest("Email tidak valid");

  const nilai = email.trim().toLowerCase();
  if (!nilai) return null;
  if (nilai.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nilai)) {
    throw badRequest("Format email tidak valid");
  }
  return nilai;
}

module.exports = {
  isUuid,
  NAMA_ROLE,
  USER_SELECT,
  kodeRole,
  formatUser,
  cekRole,
  cekUsername,
  cekNama,
  cekPassword,
  cekEmail,
};
