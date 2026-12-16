const express = require("express");
const { rateLimit } = require("express-rate-limit");
const authController = require("../controllers/auth.controller");
const autentikasi = require("../middlewares/auth.middleware");

// Maksimal 10 percobaan login GAGAL per IP setiap 15 menit.
const batasLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Terlalu banyak percobaan login. Coba lagi beberapa menit lagi." },
});

const router = express.Router();

router.post("/login", batasLogin, authController.login);
router.get("/me", autentikasi, authController.me);

module.exports = router;
