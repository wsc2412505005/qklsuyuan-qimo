// 溯源路由：商品批次登记、溯源事件上链、存证核验、公众查询
const express = require("express");
const {
  db,
  save,
  nextId,
  findParty,
  partyByRole,
  authenticate,
  requireRoles,
  wrap,
  ok,
  httpError,
  pagination,
  paginate,
  audit
} = require("../gongju/bendiShuju");
const { hashObject, sign, verify, sha256, canonicalJson } = require("../gongju/qianmingGongju");
const { submitTransaction, readChain } = require("../gongju/qukuailianKehu");
const { EVENT_TYPE_MAP } = require("../peizhi/juesePeizhi");

const router = express.Router();

const STATUS_BY_EVENT = { 4: "IN_TRANSIT", 5: "IN_TRANSIT", 6: "DECLARED", 7: "INSPECTED", 8: "RELEASED", 9: "DELIVERED" };
const STATUS_ORDER = ["REGISTERED", "IN_TRANSIT", "DECLARED", "INSPECTED", "RELEASED", "DELIVERED"];

function nextStatus(current, eventType) {
  const target = STATUS_BY_EVENT[eventType];
  if (!target || current === "REJECTED") return current;
  return STATUS_ORDER.indexOf(target) > STATUS_ORDER.indexOf(current) ? target : current;
}

// 业务方对规范化载荷签名，生成可直接提交给链节点的交易
function buildSignedTx(party, payload) {
  const raw = canonicalJson(payload);
  return {
    payload,
    raw,
    payloadHash: sha256(raw),
    signature: sign(raw, party.privateKey),
    publicKey: party.publicKey,
    signer: party.partyCode
  };
}

function batchView(batch) {
  const data = db();
  const product = data.products.find((item) => item.id === batch.productId) || null;
  const creator = data.users.find((item) => item.id === batch.createdById) || null;
  return {
    ...batch,
    product,
    createdBy: creator ? { id: creator.id, displayName: creator.displayName, username: creator.username } : null,
    eventCount: data.events.filter((item) => item.batchId === batch.id).length,
    declarationCount: data.declarations.filter((item) => item.batchId === batch.id).length
  };
}

function batchDetail(batch) {
  const data = db();
  const events = data.events
    .filter((item) => item.batchId === batch.id)
    .sort((a, b) => a.seq - b.seq)
    .map((item) => ({
      ...item,
      operator: data.parties.find((party) => party.id === item.operatorId) || null
    }));
  const declarations = data.declarations
    .filter((item) => item.batchId === batch.id)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((item) => ({
      ...item,
      certificate: data.certificates.find((cert) => cert.declarationId === item.id) || null
    }));
  return { ...batchView(batch), events, declarations };
}

// 三重核验：链下重算哈希、数据库记录哈希、链上区块哈希
async function verifyBatch(batch) {
  let chain;
  try {
    chain = await readChain();
  } catch (error) {
    return { chainAvailable: false, allOk: false, error: error.message, checks: [], height: 0 };
  }
  const data = db();
  const blocks = chain.filter((block) => block.data && block.data.payload && block.data.payload.batchNo === batch.batchNo);
  const checks = [];

  const registerBlock = blocks.find((block) => block.data.payload.type === "BATCH_REGISTER");
  checks.push({
    name: "批次登记存证",
    ok:
      Boolean(registerBlock) &&
      registerBlock.data.payload.productHash === batch.productHash &&
      registerBlock.data.payload.metadataHash === batch.metadataHash,
    reason: registerBlock ? "链上商品/元数据哈希与数据库一致" : "链上缺少批次登记存证"
  });

  blocks.forEach((block) => {
    const signatureOk =
      sha256(block.data.raw) === block.data.payloadHash &&
      verify(block.data.raw, block.data.signature, block.data.publicKey);
    checks.push({
      name: `区块 #${block.index} 签名校验`,
      ok: signatureOk,
      reason: signatureOk ? "签名有效" : "签名或载荷哈希校验失败"
    });
  });

  const events = data.events.filter((item) => item.batchId === batch.id);
  events.forEach((event) => {
    const block = blocks.find(
      (item) => item.data.payload.type === "TRACE_EVENT" && item.data.payload.seq === event.seq
    );
    checks.push({
      name: `事件 #${event.seq} ${event.title}`,
      ok: Boolean(block) && block.data.payloadHash === event.payloadHash,
      reason: block ? "事件哈希与链上存证一致" : "链上缺少对应事件存证"
    });
  });

  const declarations = data.declarations.filter((item) => item.batchId === batch.id);
  declarations.forEach((declaration) => {
    // 报关/查验/放行区块按单号检索，避免受 payload 是否携带 batchNo 影响
    const declarationBlock = chain.find(
      (item) =>
        item.data &&
        item.data.payload &&
        item.data.payload.type === "DECLARATION" &&
        item.data.payload.declarationNo === declaration.declarationNo
    );
    checks.push({
      name: `报关单 ${declaration.declarationNo}`,
      ok: Boolean(declarationBlock) && declarationBlock.data.payloadHash === declaration.declarationHash,
      reason: declarationBlock ? "报关哈希与链上存证一致" : "链上缺少报关存证"
    });

    if (declaration.inspectionHash) {
      const inspectionBlock = chain.find(
        (item) =>
          item.data &&
          item.data.payload &&
          item.data.payload.type === "INSPECTION" &&
          item.data.payload.declarationNo === declaration.declarationNo
      );
      checks.push({
        name: `查验结论 ${declaration.declarationNo}`,
        ok: Boolean(inspectionBlock) && inspectionBlock.data.payloadHash === declaration.inspectionHash,
        reason: inspectionBlock ? "查验哈希与链上存证一致" : "链上缺少查验存证"
      });
    }

    const certificate = data.certificates.find((item) => item.declarationId === declaration.id);
    if (certificate) {
      const certBlock = chain.find(
        (item) =>
          item.data && item.data.payload && item.data.payload.type === "RELEASE" && item.data.payload.certNo === certificate.certNo
      );
      checks.push({
        name: `通关证书 ${certificate.certNo}`,
        ok: Boolean(certBlock) && certBlock.data.payloadHash === certificate.certHash,
        reason: certBlock ? "证书哈希与链上存证一致" : "链上缺少证书存证"
      });
    }
  });

  return {
    chainAvailable: true,
    allOk: checks.length > 0 && checks.every((item) => item.ok),
    checks,
    blockCount: blocks.length,
    height: chain.length - 1
  };
}

// ---------- 公开查询（无需登录） ----------
router.get(
  "/trace/public/:traceCode",
  wrap(async (req, res) => {
    const batch = db().batches.find((item) => item.traceCode === String(req.params.traceCode).toUpperCase());
    if (!batch) throw httpError(404, "溯源码不存在或已失效");
    const detail = batchDetail(batch);
    const verification = await verifyBatch(batch);
    return ok(res, {
      batch: {
        batchNo: detail.batchNo,
        traceCode: detail.traceCode,
        quantity: detail.quantity,
        unit: detail.unit,
        productionDate: detail.productionDate,
        expiryDate: detail.expiryDate,
        originCountry: detail.originCountry,
        destCountry: detail.destCountry,
        portCode: detail.portCode,
        status: detail.status,
        product: detail.product
      },
      events: detail.events,
      declarations: detail.declarations,
      verification
    });
  })
);

router.use(authenticate);

// ---------- 批次 ----------
router.get(
  "/batches",
  wrap(async (req, res) => {
    const { page, pageSize } = pagination(req);
    const keyword = String(req.query.keyword || "").trim().toLowerCase();
    const status = String(req.query.status || "").trim();
    let list = db().batches.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    if (status) list = list.filter((item) => item.status === status);
    let views = list.map(batchView);
    if (keyword) {
      views = views.filter(
        (item) =>
          item.batchNo.toLowerCase().includes(keyword) ||
          item.traceCode.toLowerCase().includes(keyword) ||
          (item.product && item.product.name.toLowerCase().includes(keyword))
      );
    }
    return ok(res, paginate(views, page, pageSize));
  })
);

router.post(
  "/batches",
  requireRoles("ADMIN", "EXPORTER"),
  wrap(async (req, res) => {
    const body = req.body || {};
    const required = ["productId", "quantity", "productionDate", "originCountry", "destCountry", "portCode"];
    const missing = required.filter((field) => body[field] === undefined || body[field] === "");
    if (missing.length > 0) throw httpError(400, `缺少必填字段：${missing.join("、")}`);
    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw httpError(400, "数量必须大于 0");

    const data = db();
    const product = data.products.find((item) => item.id === body.productId);
    if (!product) throw httpError(404, "商品不存在");

    const producer = partyByRole("EXPORTER");
    if (!producer) throw httpError(400, "出口商业务方不存在，请先初始化");

    const stockCode = `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    const batchNo = String(body.batchNo || stockCode).trim().toUpperCase();
    if (data.batches.some((item) => item.batchNo === batchNo)) throw httpError(409, `批次号 ${batchNo} 已存在`);

    let traceCode = "";
    do {
      traceCode = `FT${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    } while (data.batches.some((item) => item.traceCode === traceCode));

    const productionDate = new Date(body.productionDate);
    if (Number.isNaN(productionDate.getTime())) throw httpError(400, "生产日期格式不正确");
    const expiryDate = body.expiryDate ? new Date(body.expiryDate) : null;
    if (expiryDate && Number.isNaN(expiryDate.getTime())) throw httpError(400, "有效期格式不正确");

    const productHash = hashObject({
      sku: product.sku,
      name: product.name,
      category: product.category,
      brand: product.brand,
      origin: product.origin,
      spec: product.spec,
      unit: product.unit
    });
    const metadataHash = hashObject({
      batchNo,
      quantity,
      unit: body.unit || product.unit || "件",
      productionDate: productionDate.toISOString(),
      expiryDate: expiryDate ? expiryDate.toISOString() : null,
      originCountry: body.originCountry,
      destCountry: body.destCountry,
      portCode: body.portCode
    });

    const payload = {
      type: "BATCH_REGISTER",
      batchNo,
      traceCode,
      productSku: product.sku,
      productName: product.name,
      quantity,
      unit: body.unit || product.unit || "件",
      productionDate: productionDate.toISOString(),
      expiryDate: expiryDate ? expiryDate.toISOString() : null,
      originCountry: body.originCountry,
      destCountry: body.destCountry,
      portCode: body.portCode,
      productHash,
      metadataHash,
      submittedAt: new Date().toISOString()
    };
    const block = await submitTransaction("EXPORTER", buildSignedTx(producer, payload));

    const batch = {
      id: nextId("batch"),
      batchNo,
      traceCode,
      productId: product.id,
      quantity,
      unit: body.unit || product.unit || "件",
      productionDate: productionDate.toISOString(),
      expiryDate: expiryDate ? expiryDate.toISOString() : null,
      originCountry: body.originCountry,
      destCountry: body.destCountry,
      portCode: body.portCode,
      status: "REGISTERED",
      productHash,
      metadataHash,
      txHash: block.hash,
      blockIndex: block.index,
      createdById: req.user.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    data.batches.push(batch);
    save();
    audit(req.user, "CREATE", "batch", `登记批次 ${batchNo}`, req.ip);
    return ok(res, { batch: batchView(batch), block }, "批次已登记并完成链上存证", 201);
  })
);

router.get(
  "/batches/:id",
  wrap(async (req, res) => {
    const batch = db().batches.find((item) => item.id === req.params.id);
    if (!batch) throw httpError(404, "批次不存在");
    const detail = batchDetail(batch);
    const verification = await verifyBatch(batch);
    return ok(res, { batch: detail, verification });
  })
);

router.get(
  "/batches/:id/verify",
  wrap(async (req, res) => {
    const batch = db().batches.find((item) => item.id === req.params.id);
    if (!batch) throw httpError(404, "批次不存在");
    return ok(res, await verifyBatch(batch));
  })
);

// ---------- 溯源事件 ----------
router.post(
  "/batches/:id/events",
  wrap(async (req, res) => {
    const body = req.body || {};
    const batch = db().batches.find((item) => item.id === req.params.id);
    if (!batch) throw httpError(404, "批次不存在");
    if (batch.status === "REJECTED") throw httpError(400, "该批次查验未通过，不能继续追加事件");

    const eventType = Number(body.eventType);
    const meta = EVENT_TYPE_MAP[eventType];
    if (!meta) throw httpError(400, "非法的事件类型");
    if (req.user.role === "ADMIN" || !meta.roles.includes(req.user.role)) {
      throw httpError(403, `当前角色无权录入「${meta.label}」事件`);
    }
    if (!body.title || String(body.title).length > 64) throw httpError(400, "事件标题必填且不超过 64 字");
    if (body.remark && String(body.remark).length > 500) throw httpError(400, "备注不超过 500 字");

    let party = req.user.partyId ? findParty(req.user.partyId) : partyByRole(req.user.role);
    if (!party || party.role !== req.user.role) party = partyByRole(req.user.role);
    if (!party) throw httpError(400, "所属业务方不存在");

    const occurredAt = body.occurredAt ? new Date(body.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) throw httpError(400, "发生时间格式不正确");

    const data = db();
    const seq = data.events.filter((item) => item.batchId === batch.id).length;
    const payload = {
      type: "TRACE_EVENT",
      batchNo: batch.batchNo,
      seq,
      eventType: meta.type,
      eventCode: meta.code,
      title: body.title || meta.label,
      location: body.location || null,
      remark: body.remark || null,
      occurredAt: occurredAt.toISOString(),
      operatorCode: party.partyCode,
      operatorName: party.name,
      extra: body.extra || {}
    };
    const tx = buildSignedTx(party, payload);
    const block = await submitTransaction(req.user.role, tx);

    const event = {
      id: nextId("event"),
      batchId: batch.id,
      seq,
      eventType: meta.type,
      eventCode: meta.code,
      title: payload.title,
      location: payload.location,
      remark: payload.remark,
      operatorId: party.id,
      occurredAt: payload.occurredAt,
      payloadJson: tx.raw,
      payloadHash: tx.payloadHash,
      txHash: block.hash,
      blockIndex: block.index,
      nodeId: party.nodeId,
      createdAt: new Date().toISOString()
    };
    data.events.push(event);

    const status = nextStatus(batch.status, meta.type);
    batch.status = status;
    batch.updatedAt = new Date().toISOString();
    save();
    audit(req.user, "CREATE", "event", `批次 ${batch.batchNo} 追加事件 ${meta.label}`, req.ip);
    return ok(res, { event, status, block }, "溯源事件已上链存证", 201);
  })
);

module.exports = router;
module.exports.verifyBatch = verifyBatch;
module.exports.buildSignedTx = buildSignedTx;
module.exports.batchDetail = batchDetail;
