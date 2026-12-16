require("dotenv").config();
const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const prisma = require("../src/config/database");
const { hashPassword } = require("../src/utils/password");
const { ROLE, NAMA_ROLE } = require("../src/constants/master");
const validator = require("../src/validators/user.validator");

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const usernameInput = await rl.question("Username admin: ");
    const namaInput = await rl.question("Nama admin: ");
    const emailInput = await rl.question("Email (opsional): ");
    const passwordInput = await rl.question("Password (minimal 8 karakter): ");

    const username = validator.validasiUsername(usernameInput);
    const nama = validator.validasiNama(namaInput);
    const email = validator.validasiEmail(emailInput);
    const password = validator.validasiPassword(passwordInput);

    if (await prisma.user.findUnique({ where: { username } }))
      throw new Error("Username sudah terdaftar.");
    const user = await prisma.user.create({
      data: {
        username,
        nama,
        email,
        passwordHash: await hashPassword(password),
        role: { connect: { nama: NAMA_ROLE[ROLE.ADMIN] } },
      },
    });
    console.log(`Admin ${user.username} berhasil dibuat.`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
