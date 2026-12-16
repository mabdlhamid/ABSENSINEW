/** Controller hanya: ambil input -> validasi -> panggil service -> kirim response. */
const userService = require("../services/user.service");
const { userResponse } = require("../responses/user.response");
const { validasiUserBaru, validasiPerubahanUser } = require("../validators/user.validator");
const { wajibUuid } = require("../validators/common.validator");

async function daftar(_req, res) {
  const users = await userService.daftarUser();
  res.json({ users: users.map(userResponse) });
}

async function buat(req, res) {
  const input = validasiUserBaru(req.body ?? {});
  const user = await userService.buatUser(input);
  res.status(201).json({ user: userResponse(user) });
}

async function ubah(req, res) {
  const id = wajibUuid(req.params.id, "ID user");
  const perubahan = validasiPerubahanUser(req.body ?? {});
  const user = await userService.ubahUser(id, perubahan, req.user.id);
  res.json({ user: userResponse(user) });
}

module.exports = { daftar, buat, ubah };
