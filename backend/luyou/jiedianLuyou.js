// 节点路由：联盟节点状态、链上区块浏览、看板统计
const express = require("express");
const {
  db,
  authenticate,
  requireRoles,
  wrap,
  ok,
  httpError,
  pagination,
  paginate
} = require("../gongju/bendiShuju");
const { nodeStatuses, readBlocks, readChain, readBlock } = require("../gongju/qukuailianKehu");
const { BATCH_STATUS_LABEL, DECLARATION_STATUS_LABEL } = require("../peizhi/juesePeizhi");

const router = express.Router();
router.use(authenticate);

router.get(
  "/nodes",
  wrap(async (req, res) => {
    const nodes = await nodeStatuses();
    const online = nodes.filter((item) => item.status === "ONLINE");
    return ok(res, {
      nodes,
      summary: {
        total: nodes.length,
        online: online.length,
        height: online.reduce((max, item) => Math.max(max, item.height), 0)
      }
    });
  })
);

router.get(
  "/parties",
  wrap(async (req, res) => {
    return ok(res, db().parties.map(({ privateKey, publicKey, ...rest }) => rest));
  })
);

router.get(
  "/chain/overview",
  wrap(async (req, res) => {
    const nodes = await nodeStatuses();
    const online = nodes.filter((item) => item.status === "ONLINE");
    return ok(res, {
      height: online.reduce((max, item) => Math.max(max, item.height), 0),
      onlineCount: online.length,
      total: nodes.length,
      nodes
    });
  })
);

router.get(
  "/chain/blocks",
  wrap(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    if (!Number.isInteger(limit) || limit < 1) throw httpError(400, "limit 必须为大于 0 的整数");
    const list = await readBlocks(limit);
    return ok(res, { list, height: list.length > 0 ? list[0].index : 0 });
  })
);

router.get(
  "/chain/blocks/:id",
  wrap(async (req, res) => {
    const id = String(req.params.id);
    if (/^\d+$/.test(id)) return ok(res, await readBlock(Number(id)));
    if (!/^[0-9a-f]{64}$/i.test(id)) throw httpError(400, "区块标识不合法，应为区块高度或 64 位哈希");
    const chain = await readChain();
    const block = chain.find((item) => item.hash === id);
    if (!block) throw httpError(404, "区块不存在");
    return ok(res, block);
  })
);

router.get(
  "/chain/tx/:hash",
  wrap(async (req, res) => {
    const hash = String(req.params.hash);
    if (!/^[0-9a-f]{64}$/i.test(hash)) throw httpError(400, "交易哈希不合法，应为 64 位哈希");
    const chain = await readChain();
    const block = chain.find((item) => item.hash === hash.toLowerCase() || item.hash === hash);
    if (!block) throw httpError(404, "交易不存在");
    return ok(res, block);
  })
);

router.get(
  "/stats/dashboard",
  wrap(async (req, res) => {
    const data = db();
    const nodes = await nodeStatuses();
    const online = nodes.filter((item) => item.status === "ONLINE");
    const countBy = (list, field) =>
      Object.entries(
        list.reduce((acc, item) => {
          acc[item[field]] = (acc[item[field]] || 0) + 1;
          return acc;
        }, {})
      ).map(([key, value]) => ({ status: key, label: (BATCH_STATUS_LABEL[key] || key), count: value }));

    const recentEvents = data.events
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 8)
      .map((event) => {
        const batch = data.batches.find((item) => item.id === event.batchId);
        return {
          id: event.id,
          batchId: event.batchId,
          batchNo: batch ? batch.batchNo : "",
          title: event.title,
          eventCode: event.eventCode,
          occurredAt: event.occurredAt,
          txHash: event.txHash
        };
      });

    const recentBatches = data.batches
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 6)
      .map((batch) => {
        const product = data.products.find((item) => item.id === batch.productId);
        return {
          id: batch.id,
          batchNo: batch.batchNo,
          traceCode: batch.traceCode,
          status: batch.status,
          productName: product ? product.name : "",
          createdAt: batch.createdAt
        };
      });

    return ok(res, {
      counts: {
        products: data.products.length,
        batches: data.batches.length,
        events: data.events.length,
        declarations: data.declarations.length,
        certificates: data.certificates.length,
        users: data.users.length
      },
      batchStatus: countBy(data.batches, "status"),
      declarationStatus: countBy(data.declarations, "status").map((item) => ({
        ...item,
        label: DECLARATION_STATUS_LABEL[item.status] || item.label
      })),
      chain: {
        height: online.reduce((max, item) => Math.max(max, item.height), 0),
        online: online.length,
        total: nodes.length,
        nodes
      },
      recentEvents,
      recentBatches
    });
  })
);

router.get(
  "/stats/public",
  wrap(async (req, res) => {
    const data = db();
    return ok(res, {
      products: data.products.length,
      batches: data.batches.length,
      events: data.events.length,
      certificates: data.certificates.length,
      releasedBatches: data.batches.filter((item) => ["RELEASED", "DELIVERED"].includes(item.status)).length
    });
  })
);

router.get(
  "/audits",
  requireRoles("ADMIN", "REGULATOR"),
  wrap(async (req, res) => {
    const { page, pageSize } = pagination(req);
    const moduleName = String(req.query.module || "").trim();
    let list = db().audits.slice();
    if (moduleName) list = list.filter((item) => item.module === moduleName);
    return ok(res, paginate(list, page, pageSize));
  })
);

module.exports = router;
