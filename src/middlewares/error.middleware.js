const { Prisma } = require("@prisma/client");
const { HttpError } = require("../utils/httpError");

const ERROR_BODY = {
  "entity.parse.failed": [400, "Body harus berupa JSON yang valid"],
  "entity.too.large": [413, "Ukuran body terlalu besar"],
};

const ERROR_PRISMA = {
  P2000: [400, "Panjang data melebihi batas yang diizinkan"],
  P2002: [409, "Data sudah digunakan atau duplikat"],
  P2003: [400, "Relasi data tidak valid"],
  P2023: [400, "Format data atau ID tidak valid"],
  P2025: [404, "Data tidak ditemukan"],
};

function notFound(req, res) {
  res.status(404).json({ message: "Endpoint tidak ditemukan" });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }

  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    Object.hasOwn(ERROR_PRISMA, err.code)
  ) {
    const [status, message] = ERROR_PRISMA[err.code];
    return res.status(status).json({ message });
  }

  if (Object.hasOwn(ERROR_BODY, err?.type)) {
    const [status, message] = ERROR_BODY[err.type];
    return res.status(status).json({ message });
  }

  console.error(err);
  res.status(500).json({ message: "Terjadi kesalahan pada server" });
}

module.exports = { notFound, errorHandler };
