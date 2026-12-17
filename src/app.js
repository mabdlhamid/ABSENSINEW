const express = require("express");
const helmet = require("helmet");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const kegiatanRoutes = require("./routes/kegiatan.routes");
const { notFound, errorHandler } = require("./middlewares/error.middleware");

const app = express();

const trustProxy = process.env.TRUST_PROXY?.trim();
if (trustProxy) {
  const hops = Number(trustProxy);
  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error("TRUST_PROXY harus berupa angka bulat 0 atau lebih");
  }
  app.set("trust proxy", hops);
}

app.use(helmet());
app.use(express.json({ limit: "100kb" }));

app.get("/", (req, res) => res.json({ message: "API Magang CI berjalan" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/kegiatan", kegiatanRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
