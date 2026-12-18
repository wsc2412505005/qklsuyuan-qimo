// 签名与哈希工具：业务数据规范化、SHA256、ed25519 签名、口令哈希
const crypto = require("crypto");

// 规范化 JSON：递归按 key 排序，保证链下重算哈希与上链时一致
function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const keys = Object.keys(value).sort();
  const body = keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",");
  return `{${body}}`;
}

function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function hashObject(value) {
  return sha256(canonicalJson(value));
}

function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  return {
    publicKey: publicKey.export({ type: "spki", format: "pem" }),
    privateKey: privateKey.export({ type: "pkcs8", format: "pem" })
  };
}

function sign(raw, privateKey) {
  return crypto.sign(null, Buffer.from(raw, "utf8"), crypto.createPrivateKey(privateKey)).toString("base64");
}

function verify(raw, signature, publicKey) {
  try {
    return crypto.verify(
      null,
      Buffer.from(raw, "utf8"),
      crypto.createPublicKey(publicKey),
      Buffer.from(signature, "base64")
    );
  } catch (error) {
    return false;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, stored) {
  try {
    const [algorithm, salt, hash] = String(stored || "").split("$");
    if (algorithm !== "scrypt" || !salt || !hash) return false;
    const derived = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(hash));
  } catch (error) {
    return false;
  }
}

module.exports = {
  canonicalJson,
  sha256,
  hashObject,
  generateKeyPair,
  sign,
  verify,
  hashPassword,
  verifyPassword
};
