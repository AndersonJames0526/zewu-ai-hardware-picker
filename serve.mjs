#!/usr/bin/env node
// 择物 · AI 硬件选品助手 —— 零依赖本地静态服务
// 用法：
//   node serve.mjs              # 默认 http://127.0.0.1:4317/index.html
//   node serve.mjs --port 5000
//   PORT=5000 node serve.mjs
// 只用 node 内置模块；不联网、不装依赖。双击 app/index.html 也能用（file://）。

import { api } from "./api.mjs";
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const HOME = "/index.html";
const HOST = process.env.HOST || "127.0.0.1";

function readPort() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if ((a === "--port" || a === "-p") && args[i + 1]) { return Number(args[i + 1]); }
    if (a.startsWith("--port=")) { return Number(a.slice("--port=".length)); }
  }
  return Number(process.env.PORT) || 4317;
}
const PORT = readPort();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

function mimeOf(file) { return MIME[extname(file).toLowerCase()] || "application/octet-stream"; }

function page(title, detail) {
  return "<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">" +
    "<title>" + title + "</title><style>" +
    "body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f6f8;color:#1b2330;" +
    "font-family:-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif}" +
    ".box{background:#fff;border:1px solid #e4e7ee;border-radius:12px;padding:26px 30px;max-width:560px;box-shadow:0 1px 2px rgba(21,32,54,.04)}" +
    "h1{font-size:18px;margin:0 0 8px}p{font-size:13.5px;line-height:1.8;color:#55617a;margin:0 0 6px}" +
    "code{background:#f3f5f9;border-radius:4px;padding:1px 6px;font-size:12.5px;font-family:Consolas,monospace}" +
    "a{color:#2f6fed;text-decoration:none}a:hover{text-decoration:underline}" +
    "</style></head><body><div class=\"box\"><h1>" + title + "</h1>" + detail +
    "<p><a href=\"" + HOME + "\">→ 回到演示首页</a></p></div></body></html>";
}

function send404(res, pathname) {
  const body = page("404 · 找不到这个文件",
    "<p>请求路径：<code>" + String(pathname).replace(/[<>&"]/g, "") + "</code></p>" +
    "<p>演示页面在 <code>/index.html</code>；也可以直接双击 <code>app/index.html</code> 用 file:// 打开。</p>");
  res.writeHead(404, { "content-type": "text/html; charset=utf-8", "content-length": Buffer.byteLength(body), "cache-control": "no-store" });
  res.end(body);
}

function log(req, status, extra) {
  const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  console.log("[" + time + "] " + (req.method || "GET") + " " + req.url + " → " + status + (extra ? "  " + extra : ""));
}

function resolvePath(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return null; }
  if (decoded.includes("\0")) { return null; }
  const rel = decoded.replace(/^\/+/, "");
  const target = normalize(join(ROOT, rel));
  if (target !== ROOT && !target.startsWith(ROOT + sep)) { return null; }
  return target;
}

const server = createServer(async (req, res) => {
  if(req.url.startsWith("/api/v1/")) return api(req,res,new URL(req.url,"http://localhost"));
  const method = (req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    log(req, 405);
    res.writeHead(405, { "allow": "GET, HEAD", "content-type": "text/plain; charset=utf-8" });
    res.end("405 只支持 GET / HEAD\n");
    return;
  }

  let pathname = "/";
  try { pathname = new URL(req.url || "/", "http://" + HOST).pathname; }
  catch { log(req, 400); send404(res, req.url || "/"); return; }

  if (pathname === "/") {
    log(req, 302, "→ " + HOME);
    res.writeHead(302, { location: HOME, "cache-control": "no-store" });
    res.end();
    return;
  }
  if (pathname === "/app") {
    log(req, 301, "→ /app/");
    res.writeHead(301, { location: "/app/", "cache-control": "no-store" });
    res.end();
    return;
  }

  const target = resolvePath(pathname);
  if (!target) {
    log(req, 403);
    res.writeHead(403, { "content-type": "text/html; charset=utf-8" });
    res.end(page("403 · 路径越界", "<p>只能访问本项目目录内的文件。</p>"));
    return;
  }

  let info;
  try { info = await stat(target); }
  catch { log(req, 404); send404(res, pathname); return; }

  let file = target;
  if (info.isDirectory()) {
    file = join(target, "index.html");
    try { info = await stat(file); }
    catch { log(req, 404, "目录下无 index.html"); send404(res, pathname); return; }
  }
  if (!info.isFile()) { log(req, 404); send404(res, pathname); return; }

  const headers = {
    "content-type": mimeOf(file),
    "content-length": info.size,
    "cache-control": "no-cache",
    "last-modified": info.mtime.toUTCString()
  };
  headers.etag = 'W/"' + info.size + "-" + info.mtimeMs + '"';
  if(req.headers["if-none-match"]===headers.etag){res.writeHead(304,{etag:headers.etag});res.end();return;}
  if (method === "HEAD") {
    log(req, 200);
    res.writeHead(200, headers);
    res.end();
    return;
  }

  log(req, 200, (info.size / 1024).toFixed(1) + "kb");
  res.writeHead(200, headers);
  const stream = createReadStream(file);
  stream.on("error", (err) => {
    console.error("读取失败：" + file + " → " + err.message);
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end("500 读取失败\n");
    } else { res.destroy(); }
  });
  stream.pipe(res);
});

server.on("clientError", (err, socket) => {
  if (socket.writable) { socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); }
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error("端口 " + PORT + " 已被占用。换一个端口重试，例如：");
    console.error("  node serve.mjs --port " + (PORT + 1));
    console.error("  $env:PORT=5000; node serve.mjs");
    process.exit(1);
  }
  console.error("服务启动失败：" + (err && err.message));
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log("");
  console.log("  择物 · AI 硬件选品助手 —— 本地演示服务");
  console.log("  目录：" + ROOT);
  console.log("");
  console.log("  打开： http://" + HOST + ":" + PORT + HOME);
  console.log("  演示： http://" + HOST + ":" + PORT + HOME + "#demo  （自动跑 4 条 + 评测）");
  console.log("  也可直接双击 app/index.html（file://，无需服务）");
  console.log("");
  console.log("  Ctrl+C 停止");
  console.log("");
});

process.on("SIGINT", () => {
  console.log("\n已停止本地服务。");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 300).unref();
});
