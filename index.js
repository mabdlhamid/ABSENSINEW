require("dotenv").config();

const { assertTokenConfig } = require("./src/utils/token");

if (!process.env.DATABASE_URL?.trim()) {
  console.error("DATABASE_URL wajib diatur di .env");
  process.exit(1);
}

try {
  assertTokenConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const app = require("./src/app");
const prisma = require("./src/config/database");

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST?.trim();

const onListening = () => {
  console.log(`Server berjalan di http://${host || "localhost"}:${port}`);
};

const server = host ? app.listen(port, host, onListening) : app.listen(port, onListening);

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;

  setTimeout(() => process.exit(1), 10000).unref();
  server.close(async () => {
    let code = 0;
    try {
      await prisma.$disconnect();
    } catch (err) {
      console.error("Gagal menutup koneksi database:", err.message);
      code = 1;
    }
    process.exit(code);
  });
  server.closeIdleConnections?.();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
