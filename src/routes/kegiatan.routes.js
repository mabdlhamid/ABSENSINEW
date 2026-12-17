const express = require("express");
const kegiatanController = require("../controllers/kegiatan.controller");
const autentikasi = require("../middlewares/auth.middleware");
const izinkanRole = require("../middlewares/role.middleware");

const hanyaPeserta = izinkanRole("PESERTA");
const hanyaPeninjau = izinkanRole("MENTOR_CI", "ADMIN");

const router = express.Router();
router.use(autentikasi);

router.get("/", kegiatanController.daftar);
router.get("/:id", kegiatanController.detail);

router.post("/", hanyaPeserta, kegiatanController.buat);
router.patch("/:id", hanyaPeserta, kegiatanController.ubah);
router.delete("/:id", hanyaPeserta, kegiatanController.hapus);

router.patch("/:id/status", hanyaPeninjau, kegiatanController.tinjau);
router.post("/:id/feedback", hanyaPeninjau, kegiatanController.tambahFeedback);

module.exports = router;
