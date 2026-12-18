// 后端联调测试：走通 商品→批次→事件→报关→查验→放行→核验→公开查询
const base = process.env.API_BASE || "http://127.0.0.1:8080/api";

let passed = 0;
let failed = 0;

async function call(method, path, body, token) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await response.json().catch(() => ({}));
  return { status: response.status, body: result };
}

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${name}${detail ? ` -> ${JSON.stringify(detail)}` : ""}`);
  }
}

async function main() {
  const adminLogin = await call("POST", "/auth/login", { username: "admin", password: "Admin@123456" });
  check("管理员登录", adminLogin.status === 200);

  const exporterLogin = await call("POST", "/auth/login", { username: "exporter01", password: "Exporter@123" });
  check("出口商登录", exporterLogin.status === 200);
  const exporterToken = exporterLogin.body.data.token;

  const logisticsLogin = await call("POST", "/auth/login", { username: "logistics01", password: "Logistics@123" });
  const logisticsToken = logisticsLogin.body.data.token;

  const regulatorLogin = await call("POST", "/auth/login", { username: "regulator01", password: "Regulator@123" });
  check("监管方登录", regulatorLogin.status === 200);
  const regulatorToken = regulatorLogin.body.data.token;

  const stamp = Date.now().toString(36).toUpperCase();

  const product = await call(
    "POST",
    "/products",
    {
      sku: `SKU-${stamp}`,
      name: "海南金钻凤梨",
      category: "热带水果",
      brand: "琼海优选",
      origin: "海南省琼海市",
      spec: "5kg/箱",
      unit: "箱",
      description: "自贸港跨境直供，全程冷链"
    },
    exporterToken
  );
  check("创建商品", product.status === 201, product.body);
  const productId = product.body.data && product.body.data.id;

  const batch = await call(
    "POST",
    "/batches",
    {
      productId,
      quantity: 120,
      unit: "箱",
      productionDate: new Date().toISOString().slice(0, 10),
      expiryDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      originCountry: "中国",
      destCountry: "新加坡",
      portCode: "CNHKN"
    },
    exporterToken
  );
  check("登记批次并上链", batch.status === 201, batch.body);
  const batchId = batch.body.data && batch.body.data.batch.id;
  const traceCode = batch.body.data && batch.body.data.batch.traceCode;

  const eventIn = await call(
    "POST",
    `/batches/${batchId}/events`,
    { eventType: 2, title: "成品入库", location: "琼海保税仓", remark: "批次入库完成" },
    exporterToken
  );
  check("追加入库事件", eventIn.status === 201, eventIn.body);

  const eventTransport = await call(
    "POST",
    `/batches/${batchId}/events`,
    { eventType: 4, title: "冷链运输", location: "海口港", remark: "全程 2-8 摄氏度" },
    logisticsToken
  );
  check("物流追加运输事件", eventTransport.status === 201, eventTransport.body);

  const declaration = await call(
    "POST",
    "/customs",
    { batchId, portCode: "CNHKN", declaredValue: 86000, currency: "CNY", clientName: "新加坡星耀贸易" },
    exporterToken
  );
  check("提交报关单", declaration.status === 201, declaration.body);
  const declarationId = declaration.body.data && declaration.body.data.declaration.id;

  const inspect = await call(
    "POST",
    `/customs/${declarationId}/inspect`,
    { passed: true, note: "单证齐全，抽检合格" },
    regulatorToken
  );
  check("录入查验结论", inspect.status === 200, inspect.body);

  const release = await call("POST", `/customs/${declarationId}/release`, {}, regulatorToken);
  check("通关放行并签发证书", release.status === 200, release.body);

  const verify = await call("GET", `/batches/${batchId}/verify`, null, exporterToken);
  check("批次存证核验通过", verify.status === 200 && verify.body.data.allOk === true, verify.body);
  check("核验包含链上区块", verify.status === 200 && verify.body.data.blockCount >= 4, verify.body.data);

  const publicTrace = await call("GET", `/trace/public/${traceCode}`);
  check("公开溯源查询", publicTrace.status === 200 && publicTrace.body.data.verification.allOk === true, publicTrace.body);

  const blockList = await call("GET", "/chain/blocks?limit=5", null, exporterToken);
  check("链上区块浏览", blockList.status === 200 && Array.isArray(blockList.body.data.list));

  const nodes = await call("GET", "/nodes", null, adminLogin.body.data.token);
  check("三节点在线", nodes.status === 200 && nodes.body.data.summary.online === 3, nodes.body.data && nodes.body.data.summary);

  console.log(`\n结果：PASS ${passed} / FAIL ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error("测试执行异常：", error);
  process.exit(1);
});
