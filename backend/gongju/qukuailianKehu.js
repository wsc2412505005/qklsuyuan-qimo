// 区块链客户端：后端通过 HTTP 与三个联盟节点通信，支持故障转移
const { CHAIN_NODES } = require("../peizhi/juesePeizhi");

async function request(url, path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout || 4000);
  try {
    const response = await fetch(`${url}${path}`, {
      method: options.method || "GET",
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.message || `节点返回 ${response.status}`);
      error.statusCode = response.status === 400 ? 400 : 502;
      throw error;
    }
    // 兼容两类返回：统一信封 { success, data } 与课程示例的直接返回
    if (result && result.success === true && Object.prototype.hasOwnProperty.call(result, "data")) {
      return result.data;
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

function nodeOfRole(role) {
  return CHAIN_NODES.find((item) => item.role === role);
}

function orderedNodes(role) {
  const primary = nodeOfRole(role);
  const rest = CHAIN_NODES.filter((item) => item.role !== role);
  return primary ? [primary, ...rest] : CHAIN_NODES;
}

async function submitTransaction(role, tx) {
  const errors = [];
  for (const node of orderedNodes(role)) {
    try {
      return await request(node.url, "/transactions", { method: "POST", body: tx });
    } catch (error) {
      errors.push(`${node.nodeId}: ${error.message}`);
    }
  }
  const failure = new Error(`链上存证失败：${errors.join("；")}`);
  failure.statusCode = 502;
  throw failure;
}

async function nodeStatuses() {
  return Promise.all(
    CHAIN_NODES.map(async (node) => {
      const started = Date.now();
      try {
        const data = await request(node.url, "/status", { timeout: 2500 });
        return {
          ...node,
          status: "ONLINE",
          height: data.height,
          peerCount: data.peerCount,
          latestBlock: data.latestBlock,
          latencyMs: Date.now() - started
        };
      } catch (error) {
        return {
          ...node,
          status: "OFFLINE",
          height: 0,
          peerCount: 0,
          latestBlock: null,
          latencyMs: Date.now() - started,
          error: error.message
        };
      }
    })
  );
}

async function readChain() {
  const errors = [];
  for (const node of CHAIN_NODES) {
    try {
      return await request(node.url, "/chain", { timeout: 3000 });
    } catch (error) {
      errors.push(`${node.nodeId}: ${error.message}`);
    }
  }
  const failure = new Error(`读取区块链失败：${errors.join("；")}`);
  failure.statusCode = 502;
  throw failure;
}

async function readBlocks(limit = 20) {
  const errors = [];
  for (const node of CHAIN_NODES) {
    try {
      const data = await request(node.url, "/blocks", { timeout: 3000 });
      const list = Array.isArray(data) ? data : data.list;
      return list.slice(-limit).reverse();
    } catch (error) {
      errors.push(`${node.nodeId}: ${error.message}`);
    }
  }
  const failure = new Error(`读取区块失败：${errors.join("；")}`);
  failure.statusCode = 502;
  throw failure;
}

async function readBlock(index) {
  const errors = [];
  for (const node of CHAIN_NODES) {
    try {
      return await request(node.url, `/blocks/${index}`, { timeout: 3000 });
    } catch (error) {
      errors.push(`${node.nodeId}: ${error.message}`);
    }
  }
  const failure = new Error(`区块不存在或节点不可用：${errors.join("；")}`);
  failure.statusCode = 404;
  throw failure;
}

module.exports = {
  CHAIN_NODES,
  submitTransaction,
  nodeStatuses,
  readChain,
  readBlocks,
  readBlock
};
