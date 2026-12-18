// 后端服务入口：认证、账号管理、路由挂载与统一异常处理
const express = require("express");
const cors = require("cors");
const {
  db,
  save,
  init,
  nextId,
  findUser,
  findParty,
  signToken,
  authenticate,
  requireRoles,
  wrap,
  ok,
  httpError,
  pagination,
  paginate,
  audit
} = require("./gongju/bendiShuju");
const { hashPassword, verifyPassword } = require("./gongju/qianmingGongju");
const { ROLES } = require("./peizhi/juesePeizhi");

const shangpinLuyou = require("./luyou/shangpinLuyou");
const suyuanLuyou = require("./luyou/suyuanLuyou");
const danzhengLuyou = require("./luyou/danzhengLuyou");
const jiedianLuyou = require("./luyou/jiedianLuyou");

init();

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : true }));
app.use(express.json({ limit: "2mb" }));

// ---------- 健康检查 ----------
app.get("/api/health", (req, res) => {
  return ok(res, {
    status: "ok",
    service: "ftp-trace-backend",
    time: new Date().toISOString(),
    counts: {
      products: db().products.length,
      batches: db().batches.length,
      events: db().events.length
    }
  });
});

// ---------- 登录与当前用户 ----------
app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) throw httpError(400, "请输入账号和密码");
    const user = findUser(String(username).trim());
    if (!user || !verifyPassword(String(password), user.passwordHash)) {
      audit(null, "LOGIN_FAILED", "auth", `账号 ${username} 登录失败`, req.ip);
      throw httpError(401, "账号或密码错误");
    }
    if (user.status !== "ACTIVE") throw httpError(403, "账号已被禁用，请联系管理员");
    audit(user, "LOGIN", "auth", "登录成功", req.ip);
    return ok(
      res,
      {
        token: signToken(user),
        user: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
          partyId: user.partyId || null
        }
      },
      "登录成功"
    );
  })
);

app.get(
  "/api/auth/me",
  authenticate,
  wrap(async (req, res) => {
    const user = req.user;
    const party = user.partyId ? findParty(user.partyId) : null;
    return ok(res, {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      party: party ? { id: party.id, partyCode: party.partyCode, name: party.name, role: party.role } : null
    });
  })
);

// ---------- 账号管理（仅管理员） ----------
app.get(
  "/api/users",
  authenticate,
  requireRoles("ADMIN"),
  wrap(async (req, res) => {
    const { page, pageSize } = pagination(req);
    const keyword = String(req.query.keyword || "").trim().toLowerCase();
    let list = db().users.map(({ passwordHash, ...rest }) => rest);
    if (keyword) list = list.filter((item) => item.username.toLowerCase().includes(keyword));
    return ok(res, paginate(list, page, pageSize));
  })
);

app.post(
  "/api/users",
  authenticate,
  requireRoles("ADMIN"),
  wrap(async (req, res) => {
    const body = req.body || {};
    const username = String(body.username || "").trim();
    if (username.length < 3 || username.length > 32) throw httpError(400, "账号长度需在 3~32 之间");
    if (!body.password || String(body.password).length < 6) throw httpError(400, "密码至少 6 位");
    if (!body.displayName) throw httpError(400, "请输入姓名");
    if (!ROLES.some((item) => item.code === body.role)) throw httpError(400, "角色不合法");
    if (findUser(username)) throw httpError(409, "账号已存在");

    const user = {
      id: nextId("user"),
      username,
      passwordHash: hashPassword(String(body.password)),
      displayName: String(body.displayName),
      role: body.role,
      partyId: body.partyId || null,
      status: "ACTIVE",
      createdAt: new Date().toISOString()
    };
    db().users.push(user);
    save();
    audit(req.user, "CREATE", "user", `新增账号 ${username}`, req.ip);
    const { passwordHash, ...safe } = user;
    return ok(res, safe, "账号创建成功", 201);
  })
);

app.patch(
  "/api/users/:id",
  authenticate,
  requireRoles("ADMIN"),
  wrap(async (req, res) => {
    const user = db().users.find((item) => item.id === req.params.id);
    if (!user) throw httpError(404, "账号不存在");
    const body = req.body || {};
    if (body.displayName) user.displayName = String(body.displayName);
    if (body.role) {
      if (!ROLES.some((item) => item.code === body.role)) throw httpError(400, "角色不合法");
      user.role = body.role;
    }
    if (body.partyId !== undefined) user.partyId = body.partyId || null;
    if (body.status) {
      if (!["ACTIVE", "DISABLED"].includes(body.status)) throw httpError(400, "状态不合法");
      user.status = body.status;
    }
    if (body.password) {
      if (String(body.password).length < 6) throw httpError(400, "密码至少 6 位");
      user.passwordHash = hashPassword(String(body.password));
    }
    save();
    audit(req.user, "UPDATE", "user", `更新账号 ${user.username}`, req.ip);
    const { passwordHash, ...safe } = user;
    return ok(res, safe, "账号更新成功");
  })
);

// ---------- 业务路由 ----------
app.use("/api", shangpinLuyou);
app.use("/api", suyuanLuyou);
app.use("/api", danzhengLuyou);
app.use("/api", jiedianLuyou);

app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: `接口不存在：${req.method} ${req.originalUrl}` });
});

// ---------- 统一异常处理 ----------
app.use((error, req, res, next) => {
  let status = error.statusCode || 500;
  let message = error.message || "服务器内部错误";
  if (error instanceof SyntaxError && error.type === "entity.parse.failed") {
    status = 400;
    message = "请求体不是合法的 JSON";
  }
  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, error);
    if (process.env.NODE_ENV === "production") message = "服务器内部错误";
  }
  res.status(status).json({ success: false, message });
});

const port = Number(process.env.PORT || 8080);
app.listen(port, () => {
  console.log(`[backend] 服务已启动：http://127.0.0.1:${port}`);
});
