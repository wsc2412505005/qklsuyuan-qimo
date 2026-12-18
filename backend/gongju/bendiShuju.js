// 本地数据库与访问控制：JSON 文件存储、JWT 认证、分页与审计
const fs = require("fs");
const os = require("os");
const path = require("path");
const jwt = require("jsonwebtoken");
const { generateKeyPair, hashPassword } = require("./qianmingGongju");

// 运行时数据放在用户目录，避免污染代码目录结构
const DATA_DIR = process.env.DATA_DIR || path.join(os.homedir(), ".ftp-trace");
const FILE = path.join(DATA_DIR, "db.json");
const LEGACY_FILE = path.join(__dirname, "..", "data", "db.json");

const JWT_SECRET = process.env.JWT_SECRET || "ftp-trace-dev-secret";

let cache = null;

function emptyDb() {
  return {
    users: [],
    parties: [],
    products: [],
    batches: [],
    events: [],
    declarations: [],
    certificates: [],
    audits: []
  };
}

function readFromDisk() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const file = fs.existsSync(FILE) ? FILE : fs.existsSync(LEGACY_FILE) ? LEGACY_FILE : null;
  if (!file) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`[shuju] 读取数据文件失败：${error.message}`);
    return null;
  }
}

function db() {
  if (!cache) cache = readFromDisk() || emptyDb();
  return cache;
}

function save() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db(), null, 2), "utf8");
}

function nextId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function findUser(username) {
  return db().users.find((item) => item.username === username);
}

function findParty(partyId) {
  return db().parties.find((item) => item.id === partyId);
}

function partyByRole(role) {
  return db().parties.find((item) => item.role === role);
}

function seedIfEmpty() {
  const data = db();
  if (data.users.length > 0) return;
  const now = new Date().toISOString();

  const parties = [
    { id: "party-exporter", partyCode: "EXPORTER-001", name: "海南跨境出口贸易有限公司", role: "EXPORTER", nodeId: "node-exporter" },
    { id: "party-logistics", partyCode: "LOGISTICS-001", name: "洋浦国际物流有限公司", role: "LOGISTICS", nodeId: "node-logistics" },
    { id: "party-regulator", partyCode: "REGULATOR-001", name: "海口海关监管中心", role: "REGULATOR", nodeId: "node-regulator" }
  ].map((item) => {
    const keys = generateKeyPair();
    return { ...item, publicKey: keys.publicKey, privateKey: keys.privateKey, createdAt: now };
  });

  const users = [
    { id: "user-admin", username: "admin", passwordHash: hashPassword("Admin@123456"), displayName: "联盟管理员", role: "ADMIN", partyId: null },
    { id: "user-exporter", username: "exporter01", passwordHash: hashPassword("Exporter@123"), displayName: "出口商业务员", role: "EXPORTER", partyId: "party-exporter" },
    { id: "user-logistics", username: "logistics01", passwordHash: hashPassword("Logistics@123"), displayName: "物流调度员", role: "LOGISTICS", partyId: "party-logistics" },
    { id: "user-regulator", username: "regulator01", passwordHash: hashPassword("Regulator@123"), displayName: "海关查验员", role: "REGULATOR", partyId: "party-regulator" }
  ].map((item) => ({ ...item, status: "ACTIVE", createdAt: now }));

  data.parties = parties;
  data.users = users;
  data.products = [];
  data.batches = [];
  data.events = [];
  data.declarations = [];
  data.certificates = [];
  data.audits = [];
  save();
  console.log("[shuju] 已初始化管理员与三个业务方账号");
}

function init() {
  db();
  seedIfEmpty();
}

function reset() {
  cache = emptyDb();
  save();
  seedIfEmpty();
}

// ---------- 接口通用能力 ----------
function wrap(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function ok(res, data, message = "ok", status = 200) {
  return res.status(status).json({ success: true, message, data });
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, partyId: user.partyId || null },
    JWT_SECRET,
    { expiresIn: "8h" }
  );
}

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next(httpError(401, "缺少访问令牌，请先登录"));
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = findUser(payload.username);
    if (!user || user.status !== "ACTIVE") return next(httpError(401, "账号不存在或已被禁用"));
    req.user = user;
    next();
  } catch (error) {
    next(httpError(401, "登录状态已失效，请重新登录"));
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, "请先登录"));
    if (!roles.includes(req.user.role)) return next(httpError(403, "当前角色无权执行该操作"));
    next();
  };
}

function pagination(req, defaultSize = 10) {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = req.query.pageSize === undefined ? defaultSize : Number(req.query.pageSize);
  if (!Number.isInteger(page) || page < 1) throw httpError(400, "分页参数 page 必须为大于 0 的整数");
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw httpError(400, "分页参数 pageSize 必须为 1~100 的整数");
  }
  return { page, pageSize, skip: (page - 1) * pageSize };
}

function paginate(list, page, pageSize) {
  const total = list.length;
  return {
    list: list.slice((page - 1) * pageSize, page * pageSize),
    pagination: { total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
  };
}

function audit(user, action, module, detail, ip) {
  const data = db();
  data.audits.unshift({
    id: nextId("audit"),
    userId: user ? user.id : null,
    username: user ? user.username : "anonymous",
    action,
    module,
    detail: detail || "",
    ip: ip || "",
    createdAt: new Date().toISOString()
  });
  data.audits = data.audits.slice(0, 2000);
  save();
}

module.exports = {
  FILE,
  db,
  save,
  init,
  reset,
  nextId,
  findUser,
  findParty,
  partyByRole,
  JWT_SECRET,
  wrap,
  ok,
  httpError,
  signToken,
  authenticate,
  requireRoles,
  pagination,
  paginate,
  audit
};
