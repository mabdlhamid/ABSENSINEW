require("dotenv").config();
const readline = require("node:readline/promises");
const prisma = require("../src/config/database");
const { hashPassword } = require("../src/utils/password");
const {
  NAMA_ROLE,
  cekUsername,
  cekNama,
  cekEmail,
  cekPassword,
} = require("../src/utils/user");

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const username = cekUsername(await rl.question("Username admin: "));
    const sudahAda = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (sudahAda) throw new Error("Username sudah terdaftar");

    const nama = cekNama(await rl.question("Nama admin: "));
    const email = cekEmail(await rl.question("Email (opsional): "));
    if (email) {
      const emailAda = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (emailAda) throw new Error("Email sudah terdaftar");
    }

    const password = cekPassword(await rl.question("Password (minimal 8 karakter): "));
    const ulang = await rl.question("Ulangi password: ");
    if (password !== ulang) throw new Error("Konfirmasi password tidak cocok");

    const user = await prisma.user.create({
      data: {
        username,
        nama,
        email,
        passwordHash: await hashPassword(password),
        role: { connect: { nama: NAMA_ROLE.ADMIN } },
      },
      select: { username: true },
    });

    console.log(`Admin ${user.username} berhasil dibuat`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  if (err?.code === "P2025") {
    console.error('Role "Admin" belum ada di tabel roles, jalankan seed database dulu');
  } else {
    console.error(err.message);
  }
  process.exitCode = 1;
});
