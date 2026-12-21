const jwt = require("jsonwebtoken");
const { isUuid } = require("./validasi");

class TokenError extends Error {}
class ConfigError extends Error {}

function getSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new ConfigError("JWT_SECRET wajib diisi minimal 32 karakter");
  }
  return secret;
}

function assertTokenConfig() {
  getSecret();
}

function buatToken(user) {
  return jwt.sign({ sub: user.id }, getSecret(), {
    algorithm: "HS256",
    expiresIn: "8h",
  });
}

function bacaToken(token) {
  const secret = getSecret();

  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (!payload || typeof payload !== "object" || !isUuid(payload.sub)) {
      throw new TokenError("Token tidak valid");
    }
    return { id: payload.sub };
  } catch (err) {
    if (err instanceof TokenError) throw err;
    throw new TokenError("Token tidak valid atau kedaluwarsa");
  }
}

module.exports = { buatToken, bacaToken, assertTokenConfig, TokenError, ConfigError };
