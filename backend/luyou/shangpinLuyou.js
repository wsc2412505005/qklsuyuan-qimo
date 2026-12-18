// 商品路由：跨境商品的维护与查询
const express = require("express");
const {
  db,
  save,
  nextId,
  authenticate,
  requireRoles,
  wrap,
  ok,
  httpError,
  pagination,
  paginate,
  audit
} = require("../gongju/bendiShuju");

const router = express.Router();

function validate(body, partial = false) {
  const errors = [];
  const rules = [
    ["sku", 2, 64, "SKU"],
    ["name", 1, 128, "商品名称"],
    ["category", 1, 64, "品类"],
    ["origin", 1, 128, "原产地"]
  ];
  rules.forEach(([field, min, max, label]) => {
    const value = body[field];
    if (value === undefined) {
      if (!partial) errors.push(`${label}必填`);
      return;
    }
    if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
      errors.push(`${label}长度需在 ${min}~${max} 之间`);
    }
  });
  ["brand", "spec", "unit", "imageUrl", "description"].forEach((field) => {
    const max = field === "description" ? 1000 : field === "imageUrl" ? 512 : 128;
    if (body[field] !== undefined && body[field] !== null && String(body[field]).length > max) {
      errors.push(`${field} 长度不能超过 ${max}`);
    }
  });
  if (errors.length > 0) throw httpError(400, errors.join("；"));
}

router.get(
  "/products",
  authenticate,
  wrap(async (req, res) => {
    const { page, pageSize } = pagination(req);
    const keyword = String(req.query.keyword || "").trim().toLowerCase();
    let list = db().products.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    if (keyword) {
      list = list.filter(
        (item) =>
          item.name.toLowerCase().includes(keyword) ||
          item.sku.toLowerCase().includes(keyword) ||
          item.category.toLowerCase().includes(keyword)
      );
    }
    return ok(res, paginate(list, page, pageSize));
  })
);

router.get(
  "/products/:id",
  authenticate,
  wrap(async (req, res) => {
    const product = db().products.find((item) => item.id === req.params.id);
    if (!product) throw httpError(404, "商品不存在");
    return ok(res, product);
  })
);

router.post(
  "/products",
  authenticate,
  requireRoles("ADMIN", "EXPORTER"),
  wrap(async (req, res) => {
    const body = req.body || {};
    validate(body);
    const data = db();
    const sku = String(body.sku).trim().toUpperCase();
    if (data.products.some((item) => item.sku === sku)) throw httpError(409, `SKU ${sku} 已存在`);
    const now = new Date().toISOString();
    const product = {
      id: nextId("product"),
      sku,
      name: String(body.name).trim(),
      category: String(body.category).trim(),
      brand: body.brand || null,
      origin: String(body.origin).trim(),
      spec: body.spec || null,
      unit: body.unit || "件",
      imageUrl: body.imageUrl || null,
      description: body.description || null,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now
    };
    data.products.push(product);
    save();
    audit(req.user, "CREATE", "product", `新增商品 ${product.name}`, req.ip);
    return ok(res, product, "商品创建成功", 201);
  })
);

router.patch(
  "/products/:id",
  authenticate,
  requireRoles("ADMIN", "EXPORTER"),
  wrap(async (req, res) => {
    const product = db().products.find((item) => item.id === req.params.id);
    if (!product) throw httpError(404, "商品不存在");
    validate(req.body || {}, true);
    ["name", "category", "brand", "origin", "spec", "unit", "imageUrl", "description"].forEach((field) => {
      if (req.body[field] !== undefined) product[field] = req.body[field];
    });
    product.updatedAt = new Date().toISOString();
    save();
    audit(req.user, "UPDATE", "product", `更新商品 ${product.name}`, req.ip);
    return ok(res, product, "商品更新成功");
  })
);

router.delete(
  "/products/:id",
  authenticate,
  requireRoles("ADMIN", "EXPORTER"),
  wrap(async (req, res) => {
    const data = db();
    const index = data.products.findIndex((item) => item.id === req.params.id);
    if (index < 0) throw httpError(404, "商品不存在");
    if (data.batches.some((item) => item.productId === req.params.id)) {
      throw httpError(409, "该商品已登记批次，不能删除");
    }
    const [removed] = data.products.splice(index, 1);
    save();
    audit(req.user, "DELETE", "product", `删除商品 ${removed.name}`, req.ip);
    return ok(res, { id: removed.id }, "商品已删除");
  })
);

module.exports = router;
