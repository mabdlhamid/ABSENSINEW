/**
 * Pengganti Prisma di memori, supaya `npm test` tidak butuh database.
 * Hanya meniru query yang benar-benar dipakai aplikasi.
 */
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { Prisma } = require("@prisma/client");
const { NAMA_ROLE } = require("../../src/utils/user");

const buatMaster = (daftarNama) => daftarNama.map((nama) => ({ id: randomUUID(), nama }));

const tabel = {
  role: buatMaster(Object.values(NAMA_ROLE)),
  statusPeserta: buatMaster(["AKTIF", "SELESAI", "DIBATALKAN"]),
  statusKegiatan: buatMaster(["MENUNGGU", "DISETUJUI", "PERLU_REVISI", "DITOLAK"]),
  user: [],
  peserta: [],
  kegiatan: [],
  feedback: [],
};

// Relasi many-to-one: nama relasi -> [tabel tujuan, kolom foreign key]
const RELASI = {
  user: { role: ["role", "roleId"] },
  peserta: { user: ["user", "userId"], status: ["statusPeserta", "statusId"] },
  kegiatan: { peserta: ["peserta", "pesertaId"], status: ["statusKegiatan", "statusId"] },
  feedback: { penulis: ["user", "ciUserId"] },
};

const cariBaris = (namaTabel, where) =>
  tabel[namaTabel].find((baris) => cocok(namaTabel, baris, where));

// Ambil isi relasi baik opsi berupa `true`, `{ include }`, maupun `{ select }`.
function ambilRelasi(namaTabel, baris, nama, opsi) {
  const opsiRelasi = typeof opsi === "object" ? opsi : {};

  if (namaTabel === "kegiatan" && nama === "feedback") {
    return tabel.feedback
      .filter((f) => f.kegiatanId === baris.id)
      .map((f) => lengkapi("feedback", f, opsiRelasi));
  }

  const relasi = RELASI[namaTabel]?.[nama];
  if (!relasi) return undefined;

  const [tujuan, kolom] = relasi;
  const terkait = baris[kolom] ? cariBaris(tujuan, { id: baris[kolom] }) : null;
  return lengkapi(tujuan, terkait, opsiRelasi);
}

// Bentuk objek hasil sesuai `select` atau `include` seperti Prisma.
function lengkapi(namaTabel, baris, { select, include } = {}) {
  if (!baris) return null;

  if (select) {
    const hasil = {};
    for (const [nama, opsi] of Object.entries(select)) {
      if (!opsi) continue;
      const isRelasi =
        (namaTabel === "kegiatan" && nama === "feedback") || Boolean(RELASI[namaTabel]?.[nama]);
      hasil[nama] = isRelasi ? ambilRelasi(namaTabel, baris, nama, opsi) : baris[nama];
    }
    return hasil;
  }

  const hasil = { ...baris };
  for (const [nama, opsi] of Object.entries(include ?? {})) {
    if (!opsi) continue;
    hasil[nama] = ambilRelasi(namaTabel, baris, nama, opsi);
  }
  return hasil;
}

function cocok(namaTabel, baris, where = {}) {
  return Object.entries(where).every(([kolom, syarat]) => {
    const relasi = RELASI[namaTabel]?.[kolom];
    if (relasi) {
      const [tujuan, kolomFk] = relasi;
      return cocok(tujuan, cariBaris(tujuan, { id: baris[kolomFk] }), syarat);
    }
    if (kolom === "tanggal") {
      return (
        (!syarat.gte || baris.tanggal >= syarat.gte) && (!syarat.lte || baris.tanggal <= syarat.lte)
      );
    }
    return baris[kolom] === syarat;
  });
}

// Mengubah `{ role: { connect: { nama } } }` menjadi `{ roleId }`.
function terapkanConnect(namaTabel, data) {
  const hasil = { ...data };
  const relasi = {
    ...RELASI[namaTabel],
    ci: ["user", "ciUserId"],
    penulis: ["user", "ciUserId"],
  };

  for (const [nama, nilai] of Object.entries(data)) {
    if (!nilai?.connect) continue;
    const [tujuan, kolom] = relasi[nama];
    hasil[kolom] = cariBaris(tujuan, nilai.connect).id;
    delete hasil[nama];
  }
  return hasil;
}

function tambah(namaTabel, data) {
  const baris = {
    id: randomUUID(),
    dibuatPada: new Date(),
    diperbaruiPada: new Date(),
    ...(namaTabel === "kegiatan" ? { dihapusPada: null } : {}),
    ...terapkanConnect(namaTabel, data),
  };
  tabel[namaTabel].push(baris);
  return baris;
}

function pastikanUnik(data, idSendiri) {
  const bentrok = tabel.user.some(
    (u) =>
      u.id !== idSendiri &&
      (u.username === data.username || (data.email && u.email === data.email)),
  );
  if (bentrok) {
    throw new Prisma.PrismaClientKnownRequestError("duplikat", {
      code: "P2002",
      clientVersion: Prisma.prismaVersion?.client ?? "test",
    });
  }
}

function model(namaTabel) {
  const cari = async ({ where, include, select }) =>
    lengkapi(namaTabel, cariBaris(namaTabel, where), { include, select });

  return {
    findUnique: cari,
    findFirst: cari,
    findMany: async ({ where, include, select, skip = 0, take = 1000 }) =>
      tabel[namaTabel]
        .filter((baris) => cocok(namaTabel, baris, where))
        .sort((a, b) => (b.tanggal ?? 0) - (a.tanggal ?? 0))
        .slice(skip, skip + take)
        .map((baris) => lengkapi(namaTabel, baris, { include, select })),
    count: async ({ where }) => tabel[namaTabel].filter((b) => cocok(namaTabel, b, where)).length,
    create: async ({ data, include, select }) =>
      lengkapi(namaTabel, tambah(namaTabel, data), { include, select }),
    update: async ({ where, data, include, select }) => {
      const baris = cariBaris(namaTabel, where);
      const { feedback, ...isi } = data;
      Object.assign(baris, terapkanConnect(namaTabel, isi));
      if (feedback) tambah("feedback", { kegiatanId: baris.id, ...feedback.create });
      return lengkapi(namaTabel, baris, { include, select });
    },
    updateMany: async ({ where, data }) => {
      const barisCocok = tabel[namaTabel].filter((b) => cocok(namaTabel, b, where));
      barisCocok.forEach((b) => Object.assign(b, data));
      return { count: barisCocok.length };
    },
  };
}

const db = {
  ...Object.fromEntries(Object.keys(tabel).map((nama) => [nama, model(nama)])),
  $transaction: async (arg) => (typeof arg === "function" ? arg(db) : Promise.all(arg)),
  $disconnect: async () => {},
};

// User punya aturan unik dan profil peserta bersarang, jadi create/update dibuat khusus.
db.user.create = async ({ data, include, select }) => {
  const { profilPeserta, ...akun } = data;
  pastikanUnik(akun);

  const user = tambah("user", { aktif: true, email: null, ...akun });
  if (profilPeserta)
    tambah("peserta", { userId: user.id, ciUserId: null, ...profilPeserta.create });
  return lengkapi("user", user, { include, select });
};

db.user.update = async ({ where, data, include, select }) => {
  const { profilPeserta, ...akun } = data;
  const user = cariBaris("user", where);
  pastikanUnik(akun, user.id);
  Object.assign(user, terapkanConnect("user", akun));

  if (profilPeserta && !cariBaris("peserta", { userId: user.id })) {
    tambah("peserta", { userId: user.id, ciUserId: null, ...profilPeserta.upsert.create });
  }
  return lengkapi("user", user, { include, select });
};

// Harus dipanggil SEBELUM require("../src/app").
function pasangFakeDb() {
  const lokasi = require.resolve(path.resolve(__dirname, "../../src/config/database.js"));
  require.cache[lokasi] = { id: lokasi, filename: lokasi, loaded: true, exports: db };
}

module.exports = { db, tabel, tambah, pasangFakeDb };
