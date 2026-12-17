const bcrypt = require("bcrypt");

const SALT_ROUNDS = 12;

function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

async function verifyPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") return false;
  if (Buffer.byteLength(password, "utf8") > 72) return false;
  return bcrypt.compare(password, storedHash);
}

module.exports = { hashPassword, verifyPassword };
