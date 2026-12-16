// Jalankan: npm test   (tidak butuh database)
const { nyalakan, matikan, call, buatAkun, login } = require("./helpers/server");
const { tabel, tambah } = require("./helpers/fakeDb");
const { tanggalHariIni, formatTanggal } = require("../src/utils/tanggal");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

// geser(-1) = kemarin, geser(1) = besok
function geser(hari) {
  const tanggal = new Date(`${tanggalHariIni()}T00:00:00Z`);
  tanggal.setUTCDate(tanggal.getUTCDate() + hari);
  return formatTanggal(tanggal);
}
const keDate = (teks) => new Date(`${teks}T00:00:00Z`);

const TOKEN = {};
const PESERTA = {};

async function buatPeserta(username, mentor, { status = "AKTIF", mulai, selesai } = {}) {
  const akun = await buatAkun(username, "PESERTA");
  PESERTA[username] = tambah("peserta", {
    userId: akun.id,
    ciUserId: mentor.id,
    statusId: tabel.statusPeserta.find((s) => s.nama === status).id,
    tanggalMulai: mulai ? keDate(mulai) : null,
    tanggalSelesai: selesai ? keDate(selesai) : null,
  });
}

before(async () => {
  await buatAkun("admin", "ADMIN");
  const mentor1 = await buatAkun("mentor1", "MENTOR_CI");
  const mentor2 = await buatAkun("mentor2", "MENTOR_CI");
  await buatPeserta("peserta1", mentor1, { mulai: geser(-30) });
  await buatPeserta("peserta2", mentor2);
  await buatPeserta("lulus", mentor1, { status: "SELESAI" });
  await buatPeserta("periodeLewat", mentor1, { mulai: geser(-30), selesai: geser(-10) });

  await nyalakan();
  for (const user of tabel.user) TOKEN[user.username] = (await login(user.username)).data.token;
});
after(matikan);

const buat = (token, data = {}) =>
  call("POST", "/api/kegiatan", {
    token,
    body: { tanggal: geser(-1), judul: "Belajar Express", uraian: "Membuat login.", ...data },
  });

// Membuat kegiatan milik peserta1 lalu mengembalikan datanya beserta fungsi pemanggil.
async function siapkan() {
  const k = (await buat(TOKEN.peserta1)).data.kegiatan;
  const url = `/api/kegiatan/${k.id}`;
  return {
    k,
    lihat: (token) => call("GET", url, { token }),
    ubah: (token, body) => call("PATCH", url, { token, body }),
    hapus: (token) => call("DELETE", url, { token }),
    tinjau: (token, body) => call("PATCH", `${url}/status`, { token, body }),
    feedback: (token, body) => call("POST", `${url}/feedback`, { token, body }),
  };
}

test("buat kegiatan: hanya peserta aktif, validasi input", async () => {
  const ok = await buat(TOKEN.peserta1);
  assert.equal(ok.status, 201);
  assert.equal(ok.data.kegiatan.status, "MENUNGGU");
  assert.equal(ok.data.kegiatan.peserta.nama, "peserta1");

  assert.equal((await buat(TOKEN.admin)).status, 403);
  assert.equal((await buat(TOKEN.mentor1)).status, 403);
  assert.equal((await buat(undefined)).status, 401);
  assert.equal((await buat(TOKEN.lulus)).status, 403);
  assert.equal((await buat(TOKEN.periodeLewat, { tanggal: geser(-5) })).status, 400);
  assert.equal((await buat(TOKEN.periodeLewat, { tanggal: geser(-15) })).status, 201);

  const salah = [
    { tanggal: geser(2) },
    { tanggal: "2026-02-31" },
    { tanggal: "14/12/2026" },
    { tanggal: geser(-60) },
    { judul: " " },
    { uraian: 123 },
    { uraian: "x".repeat(5001) },
  ];
  for (const data of salah) {
    assert.equal((await buat(TOKEN.peserta1, data)).status, 400, JSON.stringify(data));
  }
});

test("daftar kegiatan: dibatasi per role, filter, pagination", async () => {
  await buat(TOKEN.peserta2, { judul: "Milik peserta2" });
  const daftar = async (token, query = "") =>
    (await call("GET", `/api/kegiatan${query}`, { token })).data;

  const judulPeserta2 = (await daftar(TOKEN.mentor2)).data.map((k) => k.judul);
  assert.deepEqual(judulPeserta2, ["Milik peserta2"]);
  assert.ok((await daftar(TOKEN.peserta1)).data.every((k) => k.peserta.nama === "peserta1"));
  assert.ok((await daftar(TOKEN.admin)).data.some((k) => k.judul === "Milik peserta2"));

  // Tidak bisa mengintip milik orang lain lewat filter.
  const intip = await daftar(TOKEN.peserta1, `?pesertaId=${PESERTA.peserta2.id}`);
  assert.equal(intip.data.length, 0);

  const halaman = await daftar(TOKEN.admin, "?page=1&limit=1&status=MENUNGGU");
  assert.equal(halaman.data.length, 1);
  assert.equal(halaman.meta.totalPages, halaman.meta.total);

  const salah = [
    "?status=ABC",
    "?status=A&status=B",
    "?page=0",
    "?limit=1000",
    "?pesertaId=2",
    "?dari=kemarin",
    `?dari=${geser(0)}&sampai=${geser(-3)}`,
  ];
  for (const query of salah) {
    const res = await call("GET", `/api/kegiatan${query}`, { token: TOKEN.admin });
    assert.equal(res.status, 400, query);
  }
});

test("detail: pemilik, mentor binaan, dan admin; selain itu 404", async () => {
  const { lihat } = await siapkan();

  assert.equal((await lihat(TOKEN.peserta1)).status, 200);
  assert.equal((await lihat(TOKEN.mentor1)).status, 200);
  assert.equal((await lihat(TOKEN.admin)).status, 200);
  assert.equal((await lihat(TOKEN.peserta2)).status, 404);
  assert.equal((await lihat(TOKEN.mentor2)).status, 404);

  const token = TOKEN.admin;
  assert.equal((await call("GET", "/api/kegiatan/1", { token })).status, 400);
  assert.equal((await call("GET", `/api/kegiatan/${randomUUID()}`, { token })).status, 404);
});

test("ubah: hanya pemilik, hanya saat MENUNGGU / PERLU_REVISI", async () => {
  const { ubah, tinjau } = await siapkan();

  assert.equal((await ubah(TOKEN.peserta1, { judul: "Diubah" })).data.kegiatan.judul, "Diubah");
  assert.equal((await ubah(TOKEN.peserta1, {})).status, 400);
  assert.equal((await ubah(TOKEN.peserta1, { tanggal: geser(3) })).status, 400);
  assert.equal((await ubah(TOKEN.peserta2, { judul: "Curang" })).status, 404);
  assert.equal((await ubah(TOKEN.mentor1, { judul: "Curang" })).status, 403);

  // Diminta revisi -> diedit -> kembali MENUNGGU.
  await tinjau(TOKEN.mentor1, { status: "PERLU_REVISI", catatan: "Tambah detail" });
  const revisi = await ubah(TOKEN.peserta1, { uraian: "Lebih lengkap" });
  assert.equal(revisi.data.kegiatan.status, "MENUNGGU");

  await tinjau(TOKEN.mentor1, { status: "DISETUJUI" });
  assert.equal((await ubah(TOKEN.peserta1, { judul: "Terlambat" })).status, 409);
});

test("tinjau: mentor binaan / admin, catatan wajib bila tidak disetujui", async () => {
  const { tinjau } = await siapkan();

  assert.equal((await tinjau(TOKEN.peserta1, { status: "DISETUJUI" })).status, 403);
  assert.equal((await tinjau(TOKEN.mentor2, { status: "DISETUJUI" })).status, 404);
  assert.equal((await tinjau(TOKEN.mentor1, { status: "MENUNGGU" })).status, 400);
  assert.equal((await tinjau(TOKEN.mentor1, { status: "DITOLAK" })).status, 400);

  const ok = await tinjau(TOKEN.mentor1, { status: "PERLU_REVISI", catatan: "Tambah hasil" });
  assert.equal(ok.data.kegiatan.status, "PERLU_REVISI");
  assert.equal(ok.data.kegiatan.feedback[0].penulis.nama, "mentor1");
  assert.equal((await tinjau(TOKEN.mentor1, { status: "DISETUJUI" })).status, 409);
});

test("feedback: mentor binaan / admin, peserta tidak boleh", async () => {
  const { lihat, feedback } = await siapkan();

  assert.equal((await feedback(TOKEN.peserta1, { isi: "halo" })).status, 403);
  assert.equal((await feedback(TOKEN.mentor2, { isi: "halo" })).status, 404);
  assert.equal((await feedback(TOKEN.mentor1, { isi: "  " })).status, 400);
  assert.equal((await feedback(TOKEN.mentor1, { isi: "x".repeat(2001) })).status, 400);
  assert.equal((await feedback(TOKEN.mentor1, { isi: "Bagus" })).status, 201);

  const detail = await lihat(TOKEN.peserta1);
  assert.equal(detail.data.kegiatan.feedback.length, 1);
  assert.equal(detail.data.kegiatan.status, "MENUNGGU");
});

test("soft delete: hilang dari API, tetapi baris tetap ada di database", async () => {
  const { k, lihat, ubah, hapus, tinjau, feedback } = await siapkan();

  assert.equal((await hapus(TOKEN.mentor1)).status, 403);
  assert.equal((await hapus(TOKEN.peserta2)).status, 404);
  assert.equal((await hapus(TOKEN.peserta1)).status, 204);

  assert.ok(tabel.kegiatan.find((baris) => baris.id === k.id).dihapusPada instanceof Date);
  assert.equal((await lihat(TOKEN.admin)).status, 404);
  assert.equal((await ubah(TOKEN.peserta1, { judul: "x" })).status, 404);
  assert.equal((await hapus(TOKEN.peserta1)).status, 404);
  assert.equal((await tinjau(TOKEN.admin, { status: "DISETUJUI" })).status, 404);
  assert.equal((await feedback(TOKEN.admin, { isi: "x" })).status, 404);

  const daftar = await call("GET", "/api/kegiatan?limit=100", { token: TOKEN.admin });
  assert.ok(!daftar.data.data.some((item) => item.id === k.id));
  assert.equal(daftar.data.meta.total, daftar.data.data.length);
});

test("kegiatan yang sudah disetujui tidak bisa dihapus", async () => {
  const { hapus, tinjau } = await siapkan();

  await tinjau(TOKEN.mentor1, { status: "DISETUJUI" });
  assert.equal((await hapus(TOKEN.peserta1)).status, 409);
});
