// 单证路由：报关申报、查验结论、通关放行与证书
const express = require("express");
const {
  db,
  save,
  nextId,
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
const { submitTransaction } = require("../gongju/qukuailianKehu");
const { buildSignedTx } = require("./suyuanLuyou");

const router = express.Router();
router.use(authenticate);

function declarationView(declaration) {
  const data = db();
  const batch = data.batches.find((item) => item.id === declaration.batchId) || null;
  const product = batch ? data.products.find((item) => item.id === batch.productId) : null;
  const certificate = data.certificates.find((item) => item.declarationId === declaration.id) || null;
  return {
    ...declaration,
    batch: batch ? { id: batch.id, batchNo: batch.batchNo, traceCode: batch.traceCode, status: batch.status, product } : null,
    certificate
  };
}

router.get(
  "/customs",
  wrap(async (req, res) => {
    const { page, pageSize } = pagination(req);
    const keyword = String(req.query.keyword || "").trim().toLowerCase();
    const status = String(req.query.status || "").trim();
    let list = db()
      .declarations.slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    if (status) list = list.filter((item) => item.status === status);
    let views = list.map(declarationView);
    if (keyword) {
      views = views.filter(
        (item) =>
          item.declarationNo.toLowerCase().includes(keyword) ||
          (item.batch && item.batch.batchNo.toLowerCase().includes(keyword)) ||
          (item.batch && item.batch.product && item.batch.product.name.toLowerCase().includes(keyword))
      );
    }
    return ok(res, paginate(views, page, pageSize));
  })
);

router.get(
  "/customs/:id",
  wrap(async (req, res) => {
    const declaration = db().declarations.find((item) => item.id === req.params.id);
    if (!declaration) throw httpError(404, "报关单不存在");
    return ok(res, declarationView(declaration));
  })
);

router.post(
  "/customs",
  requireRoles("EXPORTER", "REGULATOR"),
  wrap(async (req, res) => {
    const body = req.body || {};
    const required = ["batchId", "portCode", "declaredValue", "currency"];
    const missing = required.filter((field) => body[field] === undefined || body[field] === "");
    if (missing.length > 0) throw httpError(400, `缺少必填字段：${missing.join("、")}`);
    const declaredValue = Number(body.declaredValue);
    if (!Number.isFinite(declaredValue) || declaredValue < 0) throw httpError(400, "申报价值必须为非负数");
    if (!/^[A-Z]{3}$/.test(String(body.currency).toUpperCase())) throw httpError(400, "币种必须为 3 位大写字母");

    const data = db();
    const batch = data.batches.find((item) => item.id === body.batchId);
    if (!batch) throw httpError(404, "批次不存在");
    if (batch.status === "REJECTED") throw httpError(400, "该批次查验未通过，无法再次申报");
    if (!["REGISTERED", "IN_TRANSIT"].includes(batch.status)) {
      throw httpError(400, `批次当前状态为「${batch.status}」，仅已登记或运输中的批次可以申报`);
    }
    const active = data.declarations.find(
      (item) => item.batchId === batch.id && ["DECLARED", "INSPECTING", "PASSED"].includes(item.status)
    );
    if (active) throw httpError(409, "该批次存在进行中的报关单，请先完成查验放行");

    const declarationNo = String(body.declarationNo || `DEC-${Date.now().toString(36).toUpperCase()}`)
      .trim()
      .toUpperCase();
    if (data.declarations.some((item) => item.declarationNo === declarationNo)) {
      throw httpError(409, `报关单号 ${declarationNo} 已存在`);
    }

    const party = partyByRole(req.user.role);
    if (!party) throw httpError(400, "所属业务方不存在");

    const payload = {
      type: "DECLARATION",
      declarationNo,
      batchNo: batch.batchNo,
      clientName: body.clientName || party.name,
      portCode: body.portCode,
      declaredValue,
      currency: String(body.currency).toUpperCase(),
      submittedAt: new Date().toISOString()
    };
    const tx = buildSignedTx(party, payload);
    const block = await submitTransaction(req.user.role, tx);

    const declaration = {
      id: nextId("decl"),
      declarationNo,
      batchId: batch.id,
      declarantId: party.id,
      clientName: payload.clientName,
      portCode: payload.portCode,
      declaredValue,
      currency: payload.currency,
      status: "DECLARED",
      declarationHash: tx.payloadHash,
      inspectionHash: null,
      inspectionNote: null,
      inspectionResult: null,
      inspectedAt: null,
      releasedAt: null,
      txHash: block.hash,
      blockIndex: block.index,
      createdAt: new Date().toISOString()
    };
    data.declarations.push(declaration);

    batch.status = "DECLARED";
    batch.updatedAt = new Date().toISOString();
    save();
    audit(req.user, "CREATE", "customs", `申报报关单 ${declarationNo}`, req.ip);
    return ok(res, { declaration: declarationView(declaration), block }, "报关单已提交并完成链上存证", 201);
  })
);

router.post(
  "/customs/:id/inspect",
  requireRoles("REGULATOR"),
  wrap(async (req, res) => {
    const body = req.body || {};
    const data = db();
    const declaration = data.declarations.find((item) => item.id === req.params.id);
    if (!declaration) throw httpError(404, "报关单不存在");
    if (!["DECLARED", "INSPECTING"].includes(declaration.status)) {
      throw httpError(400, "当前报关单状态不允许录入查验结论");
    }
    if (typeof body.passed !== "boolean") throw httpError(400, "passed 必须为布尔值");
    if (body.note && String(body.note).length > 500) throw httpError(400, "查验备注不超过 500 字");

    const party = partyByRole("REGULATOR");
    const inspectionNo = body.inspectionNo || `INS-${Date.now().toString(36).toUpperCase()}`;
    const payload = {
      type: "INSPECTION",
      declarationNo: declaration.declarationNo,
      inspectionNo,
      passed: body.passed,
      note: body.note || null,
      inspectedAt: new Date().toISOString()
    };
    const tx = buildSignedTx(party, payload);
    const block = await submitTransaction("REGULATOR", tx);

    declaration.status = body.passed ? "PASSED" : "REJECTED";
    declaration.inspectionHash = tx.payloadHash;
    declaration.inspectionNote = body.note || null;
    declaration.inspectionResult = body.passed ? "PASS" : "FAIL";
    declaration.inspectedAt = payload.inspectedAt;
    declaration.txHash = block.hash;
    declaration.blockIndex = block.index;

    const batch = data.batches.find((item) => item.id === declaration.batchId);
    if (batch) {
      batch.status = body.passed ? "INSPECTED" : "REJECTED";
      batch.updatedAt = new Date().toISOString();
    }
    save();
    audit(req.user, "UPDATE", "customs", `录入查验结论 ${declaration.declarationNo}`, req.ip);
    return ok(res, { declaration: declarationView(declaration), inspectionNo, block }, "查验结论已上链");
  })
);

router.post(
  "/customs/:id/release",
  requireRoles("REGULATOR"),
  wrap(async (req, res) => {
    const data = db();
    const declaration = data.declarations.find((item) => item.id === req.params.id);
    if (!declaration) throw httpError(404, "报关单不存在");
    if (declaration.status !== "PASSED") throw httpError(400, "仅查验通过的报关单可以放行");
    if (data.certificates.some((item) => item.declarationId === declaration.id)) {
      throw httpError(409, "该报关单已签发通关证书");
    }
    const batch = data.batches.find((item) => item.id === declaration.batchId);
    if (!batch) throw httpError(404, "批次不存在");

    const party = partyByRole("REGULATOR");
    const now = new Date();
    const validUntil = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    const certNo = `CERT-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
      .toString(36)
      .slice(2, 8)
      .toUpperCase()}`;
    const payload = {
      type: "RELEASE",
      declarationNo: declaration.declarationNo,
      batchNo: batch.batchNo,
      certNo,
      issuedBy: party.name,
      issuedAt: now.toISOString(),
      validUntil: validUntil.toISOString()
    };
    const tx = buildSignedTx(party, payload);
    const block = await submitTransaction("REGULATOR", tx);

    const certificate = {
      id: nextId("cert"),
      certNo,
      declarationId: declaration.id,
      batchId: batch.id,
      issuedBy: party.name,
      issuedAt: now.toISOString(),
      validUntil: validUntil.toISOString(),
      certHash: tx.payloadHash,
      txHash: block.hash,
      blockIndex: block.index
    };
    data.certificates.push(certificate);

    declaration.status = "RELEASED";
    declaration.releasedAt = now.toISOString();
    declaration.txHash = block.hash;
    declaration.blockIndex = block.index;
    batch.status = "RELEASED";
    batch.updatedAt = now.toISOString();
    save();
    audit(req.user, "UPDATE", "customs", `通关放行 ${declaration.declarationNo}`, req.ip);
    return ok(res, { declaration: declarationView(declaration), certificate, block }, "通关放行完成，证书已签发上链");
  })
);

module.exports = router;
