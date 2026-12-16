/** Satu tempat untuk semua response error. Controller tidak perlu try/catch. */
const { HttpError } = require("../utils/httpError");

// Kode error bawaan Express dan Prisma.
const ERROR_DIKENAL = {
  "entity.parse.failed": [400, "Body harus berupa JSON yang valid."],
  "entity.too.large": [413, "Ukuran body terlalu besar."],
  P2002: [409, "Username atau email sudah digunakan."],
  P2003: [400, "Relasi data tidak valid."],
  P2025: [404, "Data tidak ditemukan."],
};

function notFound(_req, res) {
  res.status(404).json({ message: "Endpoint tidak ditemukan." });
}

// Express mengenali error handler dari 4 parameternya, jadi `next` harus tetap ditulis.
function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof HttpError) {
    return res.status(error.status).json({ message: error.message });
  }

  const dikenal = ERROR_DIKENAL[error?.type ?? error?.code];
  if (dikenal) {
    const [status, message] = dikenal;
    return res.status(status).json({ message });
  }

  console.error(error);
  res.status(500).json({ message: "Terjadi kesalahan pada server." });
}

module.exports = { notFound, errorHandler };
