const { forbidden } = require("../utils/httpError");

function izinkanRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      throw forbidden("Role tidak memiliki akses");
    }
    next();
  };
}

module.exports = izinkanRole;
