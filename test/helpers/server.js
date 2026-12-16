/** Menyalakan aplikasi di port acak dan menyediakan fungsi untuk memanggil API. */
process.env.JWT_SECRET = "x".repeat(40);

const bcrypt = require("bcrypt");
const { tabel, tambah, pasangFakeDb } = require("./fakeDb");
const { NAMA_ROLE } = require("../../src/constants/master");

pasangFakeDb();
const app = require("../../src/app");

const PASSWORD = "password123";
let server;
let baseUrl;

async function nyalakan() {
  await new Promise((resolve) => (server = app.listen(0, resolve)));
  baseUrl = `http://localhost:${server.address().port}`;
}

const matikan = () => server.close();

async function call(method, url, { body, token, raw } = {}) {
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetch(baseUrl + url, {
    method,
    headers,
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function buatAkun(username, role) {
  const roleId = tabel.role.find((r) => r.nama === NAMA_ROLE[role]).id;
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  return tambah("user", {
    username,
    nama: username,
    email: null,
    passwordHash,
    roleId,
    aktif: true,
  });
}

async function login(username, password = PASSWORD) {
  return call("POST", "/api/auth/login", { body: { username, password } });
}

module.exports = { nyalakan, matikan, call, buatAkun, login };
