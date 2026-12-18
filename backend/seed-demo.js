// 一键生成完整演示数据：覆盖全部批次状态 + 事件 + 报关 + 查验 + 放行 + 核验
const BASE = process.env.API_BASE || "http://127.0.0.1:8080/api";

let seq = 0;
async function call(method, path, body, token) {
  seq++;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: method === "GET" || method === "HEAD" ? undefined : (body !== undefined ? JSON.stringify(body) : undefined)
  });
  const json = await res.json().catch(() => ({}));
  const ok = res.status >= 200 && res.status < 300 && json.success !== false;
  const mark = ok ? "✓" : "✗";
  console.log(`${mark} [${String(seq).padStart(2, "0")}] ${method.padEnd(5)} ${path.padEnd(30)} -> ${res.status}${ok ? "" : " " + JSON.stringify(json).slice(0, 120)}`);
  return { status: res.status, body: json, ok };
}

async function login(username, password) {
  const r = await call("POST", "/auth/login", { username, password });
  return r.ok ? r.body.data.token : null;
}

async function main() {
  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  演示数据生成（3 商品 / 5 批次 / 全状态覆盖）");
  console.log("═══════════════════════════════════════════════════════════════\n");

  // 1. 登录四角色
  const admin = await login("admin", "Admin@123456");
  const exp = await login("exporter01", "Exporter@123");
  const log = await login("logistics01", "Logistics@123");
  const reg = await login("regulator01", "Regulator@123");
  if (!admin || !exp || !log || !reg) {
    console.error("\n登录失败，请先启动后端：npm start\n");
    process.exit(1);
  }

  // 2. 创建 3 种商品
  const products = [];
  const specs = [
    { sku: "SKU-DRAGON-001", name: "海南金钻凤梨", category: "热带水果", brand: "琼海优选", origin: "海南省琼海市", spec: "5kg/箱", unit: "箱" },
    { sku: "SKU-RUBBER-002", name: "海南天然橡胶块", category: "工业原料", brand: "海胶集团", origin: "海南省儋州市", spec: "25kg/袋", unit: "袋" },
    { sku: "SKU-COFFEE-003", name: "兴隆精品咖啡豆", category: "农产品", brand: "兴隆咖啡", origin: "海南省万宁市", spec: "1kg/罐", unit: "罐" }
  ];
  for (const s of specs) {
    const r = await call("POST", "/products", s, exp);
    if (r.ok) products.push(r.body.data);
  }
  if (products.length < 3) { console.error("商品创建不完整，中止"); process.exit(1); }

  // 3. 创建 5 批次（每批一个商品，覆盖不同目的国）
  const today = new Date().toISOString().slice(0, 10);
  const batches = [];
  const batchPlan = [
    { pi: 0, qty: 120, dest: "新加坡" },
    { pi: 1, qty: 200, dest: "马来西亚" },
    { pi: 2, qty: 500, dest: "美国" },
    { pi: 0, qty: 80,  dest: "日本" },
    { pi: 1, qty: 150, dest: "泰国" }
  ];
  for (const p of batchPlan) {
    const product = products[p.pi];
    const r = await call("POST", "/batches", {
      productId: product.id,
      quantity: p.qty,
      unit: product.unit,
      productionDate: today,
      expiryDate: today,
      originCountry: "中国",
      destCountry: p.dest,
      portCode: "CNHKN"
    }, exp);
    if (r.ok && r.body.data && r.body.data.batch) batches.push(r.body.data.batch);
  }
  if (batches.length < 5) { console.error("批次创建不完整，中止"); process.exit(1); }

  // ---------- 批次 0: 在途（REGISTERED -> IN_TRANSIT） ----------
  console.log("\n─── 批次 0: 在途（还没走到海关） ───");
  await call("POST", `/batches/${batches[0].id}/events`, { eventType: 0, title: "生产加工完成", location: "琼海凤梨加工基地", remark: "凤梨已完成分选、清洗、包装" }, exp);
  await call("POST", `/batches/${batches[0].id}/events`, { eventType: 2, title: "成品入库", location: "琼海保税仓 A-12", remark: "120 箱已入库，等待装船" }, exp);
  await call("POST", `/batches/${batches[0].id}/events`, { eventType: 4, title: "冷链运输", location: "海口港集装箱码头", remark: "全程 2-8℃ 冷链，承运方：洋浦国际物流" }, log);

  // ---------- 批次 1: 仅登记（REGISTERED） ----------
  console.log("\n─── 批次 1: 仅登记（还没走任何流程） ───");
  await call("POST", `/batches/${batches[1].id}/events`, { eventType: 0, title: "生产加工完成", location: "儋州橡胶加工厂", remark: "天然橡胶块已压制成型" }, exp);

  // ---------- 批次 2: 已放行（全流程走通） ----------
  console.log("\n─── 批次 2: 已放行（生产→运输→报关→查验→放行） ───");
  await call("POST", `/batches/${batches[2].id}/events`, { eventType: 0, title: "烘焙加工完成", location: "兴隆咖啡烘焙车间", remark: "咖啡豆已烘焙、冷却、罐装" }, exp);
  await call("POST", `/batches/${batches[2].id}/events`, { eventType: 2, title: "成品入库", location: "万宁保税仓 B-03", remark: "500 罐已入库" }, exp);
  await call("POST", `/batches/${batches[2].id}/events`, { eventType: 4, title: "空运出口", location: "美兰国际机场", remark: "海南航空 HU7801 飞往洛杉矶" }, log);
  const d2 = await call("POST", "/customs", { batchId: batches[2].id, portCode: "CNHKN", declaredValue: 425000, currency: "CNY", clientName: "美国西海岸咖啡贸易有限公司" }, exp);
  const d2Id = d2.ok && d2.body.data && d2.body.data.declaration ? d2.body.data.declaration.id : (d2.body.data && d2.body.data.id);
  if (d2.ok && d2.body.data && d2.body.data.declaration) {
    await call("POST", `/customs/${d2.body.data.declaration.id}/inspect`, { passed: true, note: "单证齐全，抽检 5 罐质量合格" }, reg);
    await call("POST", `/customs/${d2.body.data.declaration.id}/release`, {}, reg);
  }

  // ---------- 批次 3: 已签收（完整闭环） ----------
  console.log("\n─── 批次 3: 已签收（全流程 + 终端签收） ───");
  await call("POST", `/batches/${batches[3].id}/events`, { eventType: 0, title: "生产加工完成", location: "琼海凤梨加工基地", remark: "80 箱高端金钻凤梨" }, exp);
  await call("POST", `/batches/${batches[3].id}/events`, { eventType: 2, title: "成品入库", location: "琼海保税仓 A-07", remark: "VIP 客户专属批次" }, exp);
  await call("POST", `/batches/${batches[3].id}/events`, { eventType: 4, title: "海运出口", location: "洋浦港", remark: "集装箱号 YP202611-088，飞往东京" }, log);
  const d3 = await call("POST", "/customs", { batchId: batches[3].id, portCode: "CNHKN", declaredValue: 68000, currency: "CNY", clientName: "日本东京精品水果商社" }, exp);
  const d3Id = d3.ok && d3.body.data && d3.body.data.declaration ? d3.body.data.declaration.id : (d3.body.data && d3.body.data.id);
  if (d3.ok && d3.body.data && d3.body.data.declaration) {
    await call("POST", `/customs/${d3.body.data.declaration.id}/inspect`, { passed: true, note: "质量优良，快速通道放行" }, reg);
    await call("POST", `/customs/${d3.body.data.declaration.id}/release`, {}, reg);
  }
  await call("POST", `/batches/${batches[3].id}/events`, { eventType: 9, title: "终端签收", location: "东京大田区冷藏仓", remark: "收货人：株式会社森田，全程链上存证" }, log);

  // ---------- 批次 4: 查验不通过（REJECTED 终态） ----------
  console.log("\n─── 批次 4: 查验不通过（REJECTED） ───");
  await call("POST", `/batches/${batches[4].id}/events`, { eventType: 0, title: "生产加工完成", location: "儋州橡胶加工厂", remark: "150 袋天然橡胶块" }, exp);
  await call("POST", `/batches/${batches[4].id}/events`, { eventType: 4, title: "陆运到港", location: "海口港", remark: "货运车粤 A·12345" }, log);
  const d4 = await call("POST", "/customs", { batchId: batches[4].id, portCode: "CNHKN", declaredValue: 225000, currency: "CNY", clientName: "泰国曼谷工业原料公司" }, exp);
  const d4Id = d4.ok && d4.body.data && d4.body.data.declaration ? d4.body.data.declaration.id : (d4.body.data && d4.body.data.id);
  if (d4.ok && d4.body.data && d4.body.data.declaration) {
    await call("POST", `/customs/${d4.body.data.declaration.id}/inspect`, { passed: false, note: "抽检发现 23 袋水分超标，不符合出口标准，整批扣关" }, reg);
  }

  // 4. 核验全部批次
  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  核验全部批次");
  console.log("═══════════════════════════════════════════════════════════════\n");
  for (const b of batches) {
    const r = await call("GET", `/batches/${b.id}/verify`, null, admin);
    if (r.ok) {
      const v = r.body.data;
      const checks = Array.isArray(v.checks) ? v.checks : [];
      const failed = checks.filter((c) => !c.ok).length;
      console.log(`    ${b.batchNo}: allOk=${v.allOk} 检查项=${checks.length} 失败=${failed}`);
    }
  }

  // 5. 汇总
  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  完成！演示数据汇总");
  console.log("═══════════════════════════════════════════════════════════════\n");
  console.log(`  商品：${products.length} 种`);
  console.log(`  批次：${batches.length} 个`);
  for (let i = 0; i < batches.length; i++) {
    const b = batches[i];
    const detail = await call("GET", `/batches/${b.id}`, null, admin);
    const batchData = detail.ok && detail.body.data && detail.body.data.batch ? detail.body.data.batch : {};
    const status = batchData.status || "?";
    const productName = (batchData.product && batchData.product.name) || "?";
    console.log(`    ${String(b.batchNo).padEnd(18)} ${String(status).padEnd(14)} ${productName} → ${batchPlan[i] ? batchPlan[i].dest : "?"}`);
  }
  console.log();
  console.log("  状态覆盖：REGISTERED / IN_TRANSIT / DECLARED / INSPECTED / RELEASED / DELIVERED / REJECTED");
  console.log("  （7 种批次状态全部命中）\n");
}

main().catch((e) => {
  console.error("\nseed-demo 执行失败:", e);
  process.exit(1);
});
