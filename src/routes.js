const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { autentikasi, izinkanRole } = require("./middlewares/auth.middleware");
const auth = require("./controllers/auth.controller");
const users = require("./controllers/user.controller");
const kegiatan = require("./controllers/kegiatan.controller");
const kehadiran = require("./controllers/kehadiran.controller");

const routes = express.Router();
const batasLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Terlalu banyak percobaan login, coba lagi beberapa menit lagi" },
});
const peserta = izinkanRole("PESERTA");
const peninjau = izinkanRole("MENTOR_CI", "ADMIN");

routes.post("/auth/login", batasLogin, auth.login);
routes.get("/auth/me", autentikasi, auth.me);

const adminRoutes = express.Router();
adminRoutes.use(autentikasi, izinkanRole("ADMIN"));
adminRoutes.get("/", users.daftar);
adminRoutes.post("/", users.buat);
adminRoutes.get("/:id/pengaturan-magang", users.detailMagang);
adminRoutes.patch("/:id/pengaturan-magang", users.ubahMagang);
adminRoutes.patch("/:id", users.ubah);
routes.use("/users", adminRoutes);

const kegiatanRoutes = express.Router();
kegiatanRoutes.use(autentikasi);
kegiatanRoutes.get("/", kegiatan.daftar);
kegiatanRoutes.get("/:id", kegiatan.detail);
kegiatanRoutes.post("/", peserta, kegiatan.buat);
kegiatanRoutes.patch("/:id", peserta, kegiatan.ubah);
kegiatanRoutes.patch("/:id/status", peninjau, kegiatan.tinjau);
kegiatanRoutes.post("/:id/feedback", peninjau, kegiatan.tambahFeedback);
routes.use("/kegiatan", kegiatanRoutes);

const kehadiranRoutes = express.Router();
kehadiranRoutes.use(autentikasi);
kehadiranRoutes.get("/", kehadiran.daftar);
kehadiranRoutes.post("/", peserta, kehadiran.buat);
kehadiranRoutes.patch("/:id", peserta, kehadiran.ubah);
kehadiranRoutes.patch("/:id/persetujuan", peninjau, kehadiran.tinjau);
routes.use("/kehadiran", kehadiranRoutes);

module.exports = routes;
