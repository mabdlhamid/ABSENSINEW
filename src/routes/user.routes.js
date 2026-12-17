const express = require("express");
const userController = require("../controllers/user.controller");
const autentikasi = require("../middlewares/auth.middleware");
const izinkanRole = require("../middlewares/role.middleware");

const router = express.Router();

router.use(autentikasi, izinkanRole("ADMIN"));
router.get("/", userController.daftar);
router.post("/", userController.buat);
router.patch("/:id", userController.ubah);

module.exports = router;
