/** Bentuk data user yang dikirim ke klien. passwordHash tidak boleh ikut. */
const { kodeRole } = require("../constants/master");

function userResponse(user) {
  return {
    id: user.id,
    username: user.username,
    nama: user.nama,
    email: user.email,
    role: kodeRole(user.role.nama),
    roleId: user.roleId,
    roleName: user.role.nama,
    aktif: user.aktif,
  };
}

module.exports = { userResponse };
