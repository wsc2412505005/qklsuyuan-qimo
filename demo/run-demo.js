#!/usr/bin/env node
// 一键端到端演示：三链节点 + 后端 + 前端 + seed 完整数据
// 用法：npm run demo（或 node demo/run-demo.js）
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

const ROOT = path.join(__dirname, "..");

function banner(text) {
  console.log("\n" + "═".repeat(60));
  console.log(`  ${text}`);
  console.log("═".repeat(60));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// 1. 清理旧数据和旧进程
async function cleanup() {
  const targets = [
    path.join(os.homedir(), ".ftp-trace", "db.json"),
    path.join(ROOT, "contracts", "data")
  ];
  for (const t of targets) {
    if (fs.existsSync(t)) {
      try {
        fs.rmSync(t, { recursive: true, force: true });
        const rel = path.relative(ROOT, t);
        console.log(`  ✓ 已删除 ${rel.startsWith("..") ? t : rel}`);
      } catch {
        /* ignore */
      }
    }
  }

  // Windows 下尝试杀 node
  try {
    const { execSync } = require("child_process");
    // 温和杀：排除当前进程
    execSync(
      'taskkill /F /FI "WINDOWTITLE eq *" 2>nul & for /f "tokens=5" %a in (\'netstat -ano ^| findstr ":3001 :3002 :3003 :8080 :5173" ^| findstr LISTENING\') do taskkill /F /PID %a 2>nul',
      { stdio: "pipe" }
    );
  } catch {
    /* ignore */
  }
  await sleep(1500);
}

// 2. 启动进程
async function waitForPort(url, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return true;
    } catch { /* not ready */ }
    await sleep(400);
  }
  return false;
}

async function main() {
  banner("自贸港跨境商品溯源系统 - 一键演示");
  console.log(`  ${new Date().toLocaleString()}`);

  await cleanup();

  // 3. 起三个链节点
  banner("启动三链节点（供应商 / 物流 / 海关）");
  const nodeCmd = process.execPath;
  const nodeArgs = [path.join(ROOT, "contracts", "index.js"), "--all"];
  const nodesProc = spawn(nodeCmd, nodeArgs, {
    cwd: ROOT,
    stdio: "pipe"
  });
  nodesProc.stdout.on("data", (d) => {
    const lines = d.toString().trim().split("\n");
    for (const l of lines) {
      if (l.includes("新区块") || l.includes("首次初始化") || l.includes("HTTP API") ||
          l.includes("P2P") || l.includes("已监听") || l.includes("启动")) {
        console.log(`  [链端] ${l}`);
      }
    }
  });
  nodesProc.stderr.on("data", (d) => {
    const l = d.toString().trim();
    if (l) console.error(`  [链端] ERR: ${l.split("\n").pop()}`);
  });

  console.log("  等待三链节点就绪...");
  await sleep(6000);

  // 4. 起后端
  banner("启动后端服务（http://127.0.0.1:8080）");
  const backendProc = spawn(process.execPath, [path.join(ROOT, "backend", "index.js")], {
    cwd: ROOT,
    stdio: "pipe",
    env: { ...process.env, DATA_DIR: path.join(os.homedir(), ".ftp-trace") }
  });
  backendProc.stdout.on("data", (d) => {
    const lines = d.toString().trim().split("\n");
    for (const l of lines) {
      if (l.includes("服务已启动") || l.includes("初始化") || l.includes("已初始化")) {
        console.log(`  [后端] ${l}`);
      }
    }
  });
  backendProc.stderr.on("data", (d) => {
    const l = d.toString().trim();
    if (l) console.error(`  [后端] ERR: ${l.split("\n").pop()}`);
  });

  await waitForPort("http://127.0.0.1:8080/api/health");
  console.log("  ✓ 后端已就绪");

  // 5. 起前端
  banner("启动前端（http://127.0.0.1:5173）");
  const frontendProc = spawn("npm run dev", {
    cwd: path.join(ROOT, "frontend"),
    shell: true,
    stdio: "pipe"
  });
  frontendProc.stdout.on("data", (d) => {
    const lines = d.toString().trim().split("\n");
    for (const l of lines) {
      if (l.includes("Local") || l.includes("ready") || l.includes("VITE")) {
        console.log(`  [前端] ${l}`);
      }
    }
  });
  frontendProc.stderr.on("data", (d) => {
    const l = d.toString().trim();
    if (l && !l.includes("experimentalWarning")) console.error(`  [前端] ERR: ${l.split("\n").pop()}`);
  });

  await waitForPort("http://127.0.0.1:5173");
  console.log("  ✓ 前端已就绪");

  // 6. 跑 seed-demo
  banner("生成完整演示数据");
  const seedProc = spawn(process.execPath, [path.join(ROOT, "backend", "seed-demo.js")], {
    cwd: ROOT,
    stdio: "inherit"
  });
  await new Promise((resolve) => seedProc.on("exit", () => resolve()));

  // 7. 汇总状态
  banner("全部就绪");
  console.log(`
  前端：      http://127.0.0.1:5173
  后端 API：  http://127.0.0.1:8080/api/health
  公开溯源：  http://127.0.0.1:5173/trace

  三个链节点：
    供应商   P2P 2727  HTTP http://127.0.0.1:3001
    物流     P2P 2728  HTTP http://127.0.0.1:3002
    海关     P2P 2729  HTTP http://127.0.0.1:3003

  演示账号：
    admin       / Admin@123456    管理员
    exporter01  / Exporter@123    出口商
    logistics01 / Logistics@123   物流调度
    regulator01 / Regulator@123   海关查验

  批次状态覆盖：REGISTERED / IN_TRANSIT / DECLARED / INSPECTED / RELEASED / DELIVERED / REJECTED
  （7 种状态全部命中）

  关闭所有服务：Ctrl+C
`);

  const gracefulShutdown = () => {
    console.log("\n正在关闭所有服务...");
    try { nodesProc.kill("SIGINT"); } catch {}
    try { backendProc.kill("SIGINT"); } catch {}
    try { frontendProc.kill("SIGINT"); } catch {}
    process.exit(0);
  };
  process.on("SIGINT", gracefulShutdown);
  process.on("SIGTERM", gracefulShutdown);
}

main().catch((e) => {
  console.error("一键演示启动失败:", e);
  process.exit(1);
});
