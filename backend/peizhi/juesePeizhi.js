// 角色、事件类型与联盟节点配置（与 contracts 的权限规则保持一致）
const ROLES = [
  { code: "ADMIN", label: "联盟管理员" },
  { code: "EXPORTER", label: "出口商" },
  { code: "LOGISTICS", label: "物流企业" },
  { code: "REGULATOR", label: "海关监管" }
];

const ROLE_LABEL = {
  ADMIN: "联盟管理员",
  EXPORTER: "出口商",
  LOGISTICS: "物流企业",
  REGULATOR: "海关监管"
};

const EVENT_TYPES = [
  { type: 0, code: "PRODUCTION", label: "生产加工", roles: ["EXPORTER"] },
  { type: 1, code: "QUALITY_CHECK", label: "质量检验", roles: ["EXPORTER", "REGULATOR"] },
  { type: 2, code: "WAREHOUSE_IN", label: "入库", roles: ["EXPORTER", "LOGISTICS"] },
  { type: 3, code: "OUTBOUND", label: "出库", roles: ["EXPORTER", "LOGISTICS", "REGULATOR"] },
  { type: 4, code: "TRANSPORT", label: "运输在途", roles: ["LOGISTICS"] },
  { type: 5, code: "HANDOVER", label: "节点交接", roles: ["EXPORTER", "LOGISTICS"] },
  { type: 6, code: "CUSTOMS_DECLARED", label: "报关申报", roles: ["REGULATOR"] },
  { type: 7, code: "CUSTOMS_INSPECTED", label: "海关查验", roles: ["REGULATOR"] },
  { type: 8, code: "CUSTOMS_RELEASED", label: "海关放行", roles: ["REGULATOR"] },
  { type: 9, code: "DELIVERED", label: "终端签收", roles: ["EXPORTER", "LOGISTICS"] },
  { type: 10, code: "OTHER", label: "其他记录", roles: ["ADMIN", "EXPORTER", "LOGISTICS", "REGULATOR"] }
];

const EVENT_TYPE_MAP = Object.fromEntries(EVENT_TYPES.map((item) => [item.type, item]));

const BATCH_STATUS_LABEL = {
  REGISTERED: "已登记",
  IN_TRANSIT: "运输中",
  DECLARED: "已报关",
  INSPECTED: "已查验",
  RELEASED: "已放行",
  DELIVERED: "已签收",
  REJECTED: "查验不通过"
};

const DECLARATION_STATUS_LABEL = {
  DECLARED: "已申报",
  INSPECTING: "查验中",
  PASSED: "查验通过",
  RELEASED: "已放行",
  REJECTED: "查验不通过"
};

// 三个业务方节点：一个业务方 = 一个节点 = 一个 HTTP 端点
const CHAIN_NODES = [
  {
    nodeId: "node-exporter",
    name: "出口商节点",
    role: "EXPORTER",
    partyCode: "EXPORTER-001",
    url: process.env.CHAIN_NODE_EXPORTER || "http://127.0.0.1:3001"
  },
  {
    nodeId: "node-logistics",
    name: "物流节点",
    role: "LOGISTICS",
    partyCode: "LOGISTICS-001",
    url: process.env.CHAIN_NODE_LOGISTICS || "http://127.0.0.1:3002"
  },
  {
    nodeId: "node-regulator",
    name: "监管节点",
    role: "REGULATOR",
    partyCode: "REGULATOR-001",
    url: process.env.CHAIN_NODE_REGULATOR || "http://127.0.0.1:3003"
  }
];

module.exports = {
  ROLES,
  ROLE_LABEL,
  EVENT_TYPES,
  EVENT_TYPE_MAP,
  BATCH_STATUS_LABEL,
  DECLARATION_STATUS_LABEL,
  CHAIN_NODES
};
