const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(nilai) {
  return typeof nilai === "string" && POLA_UUID.test(nilai);
}

module.exports = { isUuid };