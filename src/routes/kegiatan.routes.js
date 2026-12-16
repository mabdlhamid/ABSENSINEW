const express = require("express");
const kegiatanController = require("../controllers/kegiatan.controller");
const autentikasi = require("../middlewares/auth.middleware");
const izinkanRole = require("../middlewares/role.middleware");
const { ROLE } = require("../constants/master");

const hanyaPeserta = izinkanRole(ROLE.PESERTA);
const hanyaPeninjau = izinkanRole(ROLE.MENTOR_CI, ROLE.ADMIN);

const router = express.Router();
router.use(autentikasi);

// Semua role boleh melihat. Data dibatasi per role di service (filterAkses).
router.get("/", kegiatanController.daftar);
router.get("/:id", kegiatanController.detail);

// Peserta mengelola kegiatannya sendiri.
router.post("/", hanyaPeserta, kegiatanController.buat);
router.patch("/:id", hanyaPeserta, kegiatanController.ubah);
router.delete("/:id", hanyaPeserta, kegiatanController.hapus);

// Mentor (untuk peserta binaannya) dan admin.
router.patch("/:id/status", hanyaPeninjau, kegiatanController.tinjau);
router.post("/:id/feedback", hanyaPeninjau, kegiatanController.tambahFeedback);

module.exports = router;
