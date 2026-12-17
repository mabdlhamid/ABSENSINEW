// Jalankan: npm test   (tidak butuh database)
const { nyalakan, matikan, call, buatAkun, login } = require("./helpers/server");
const { tabel, tambah } = require("./helpers/fakeDb");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const TOKEN = {};
const AKUN = {};
const profil = (userId) => tabel.peserta.find((p) => p.userId === userId);

before(async () => {
  AKUN.admin = await buatAkun("admin", "ADMIN");
  AKUN.peserta = await buatAkun("peserta1", "PESERTA");
  AKUN.mentor = await buatAkun("mentor1", "MENTOR_CI");
  tambah("peserta", { userId: AKUN.peserta.id, ciUserId: AKUN.mentor.id });

  await nyalakan();
  TOKEN.admin = (await login("admin")).data.token;
  TOKEN.peserta = (await login("peserta1")).data.token;
});
after(matikan);

test("login: sukses, salah password, user tidak ada, input berbahaya", async () => {
  const status = async (body) => (await call("POST", "/api/auth/login", { body })).status;

  assert.equal(await status({ username: "admin", password: "password123" }), 200);
  assert.equal(await status({ username: "admin", password: "salah" }), 401);
  assert.equal(await status({ username: "tidakada", password: "password123" }), 401);
  assert.equal(await status({ username: { contains: "" }, password: "x" }), 400);
  assert.equal(await status({}), 400);
});

test("JSON rusak -> 400, body > 100KB -> 413, route tak ada -> 404", async () => {
  assert.equal((await call("POST", "/api/auth/login", { raw: "{bad" })).status, 400);
  assert.equal((await login("a", "x".repeat(1_100_000))).status, 413);
  assert.equal((await call("GET", "/api/foo")).status, 404);
  assert.equal((await call("GET", "/api/jenis-kegiatan", { token: TOKEN.admin })).status, 404);
});

test("token: tanpa token, alg=none, payload palsu, sampah", async () => {
  const me = async (token) => (await call("GET", "/api/auth/me", { token })).status;
  const encode = (nilai) => Buffer.from(JSON.stringify(nilai)).toString("base64url");
  const [header, payload, signature] = TOKEN.admin.split(".");

  assert.equal(await me(undefined), 401);
  assert.equal(await me(`${encode({ alg: "none" })}.${payload}.`), 401);
  const palsu = encode({ sub: AKUN.admin.id, iat: 1, exp: 9999999999 });
  assert.equal(await me(`${header}.${palsu}.${signature}`), 401);
  assert.equal(await me(`${header}.${encode(null)}.${signature}`), 401);
  assert.equal(await me("abc"), 401);
  assert.equal(await me(TOKEN.admin), 200);
});

test("RBAC: PESERTA tidak boleh akses /api/users", async () => {
  assert.equal((await call("GET", "/api/users", { token: TOKEN.peserta })).status, 403);

  const res = await call("GET", "/api/users", { token: TOKEN.admin });
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.users.map((u) => u.role).sort(), ["ADMIN", "MENTOR_CI", "PESERTA"]);
  assert.ok(res.data.users.every((u) => u.passwordHash === undefined));
});

test("buat user: validasi input dan profil peserta", async () => {
  const buat = (data) =>
    call("POST", "/api/users", {
      token: TOKEN.admin,
      body: { nama: "Budi", password: "password123", role: "PESERTA", ...data },
    });

  const ok = await buat({ username: "budi", email: "Budi@X.com", ciUserId: AKUN.mentor.id });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.email, "budi@x.com");
  assert.equal(profil(ok.data.user.id).ciUserId, AKUN.mentor.id);
  assert.ok(profil(ok.data.user.id).statusId, "profil baru harus punya status");

  assert.equal((await buat({ username: "budi2", email: "BUDI@x.com" })).status, 409);

  const salah = [
    { username: "a".repeat(21) },
    { username: "<b>" },
    { username: "ok1", role: "toString" },
    { username: "ok2", nama: 123 },
    { username: "ok3", password: "        " },
    { username: "ok4", email: "bukan-email" },
    { username: "ok5", ciUserId: "1" },
    { username: "ok6", ciUserId: AKUN.admin.id }, // bukan mentor
    { username: "ok7", ciUserId: randomUUID() },
  ];
  for (const data of salah) assert.equal((await buat(data)).status, 400, JSON.stringify(data));
});

test("ubah user: proteksi diri sendiri dan konsistensi role", async () => {
  const ubah = (id, body) => call("PATCH", `/api/users/${id}`, { token: TOKEN.admin, body });

  assert.equal((await ubah("1", { nama: "x" })).status, 400);
  assert.equal((await ubah(randomUUID(), { nama: "x" })).status, 404);
  assert.equal((await ubah(AKUN.admin.id, { aktif: false })).status, 400);
  assert.equal((await ubah(AKUN.admin.id, { role: "PESERTA" })).status, 400);
  assert.equal((await ubah(AKUN.peserta.id, { password: "123" })).status, 400);
  assert.equal((await ubah(AKUN.peserta.id, { username: "hacked" })).status, 400);
  assert.equal(AKUN.peserta.username, "peserta1"); // username tidak bisa diubah

  // Mentor diturunkan: peserta binaannya dilepas, profil peserta dibuat.
  assert.equal((await ubah(AKUN.mentor.id, { role: "PESERTA" })).status, 200);
  assert.equal(profil(AKUN.peserta.id).ciUserId, null);
  assert.ok(profil(AKUN.mentor.id));

  // User nonaktif langsung ditolak walau tokennya masih berlaku.
  assert.equal((await ubah(AKUN.peserta.id, { aktif: false })).status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token: TOKEN.peserta })).status, 401);
});

test("rate limit login -> 429 setelah terlalu banyak percobaan gagal", async () => {
  let terakhir;
  for (let i = 0; i < 31; i++) {
    terakhir = await login("admin", "salah");
    if (terakhir.status === 429) break;
  }
  assert.equal(terakhir.status, 429);
});
