const { forbidden } = require("../utils/httpError");

function izinkanRole(...roleDiizinkan) {
  return (req, _res, next) => {
    if (!roleDiizinkan.includes(req.user?.role)) throw forbidden("Role tidak memiliki akses.");
    next();
  };
}

module.exports = izinkanRole;
