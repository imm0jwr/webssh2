import http from "node:http";
import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { createProxyServer } from "http-proxy";

const PORT = Number(process.env.PORT || 8080);
const APP_AUTH_USER = process.env.APP_AUTH_USER || "";
const APP_AUTH_PASSWORD = process.env.APP_AUTH_PASSWORD || "";
const INTERNAL_PORT = 2222;

if (!APP_AUTH_USER || !APP_AUTH_PASSWORD) {
  console.error("Missing APP_AUTH_USER or APP_AUTH_PASSWORD. Refusing to start.");
  process.exit(1);
}

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

function isAuthorized(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return false;

  let decoded;
  try {
    decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  } catch {
    return false;
  }

  const separator = decoded.indexOf(":");
  if (separator < 1) return false;

  const username = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);

  return constantTimeEqual(username, APP_AUTH_USER)
    && constantTimeEqual(password, APP_AUTH_PASSWORD);
}

function unauthorized(res) {
  res.writeHead(401, {
    "WWW-Authenticate": 'Basic realm="WebSSH2 Gateway", charset="UTF-8"',
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8"
  });
  res.end("Authentication required");
}

const proxy = createProxyServer({
  target: `http://127.0.0.1:${INTERNAL_PORT}`,
  ws: true,
  xfwd: true,
  changeOrigin: false,
  proxyTimeout: 0,
  timeout: 0
});

proxy.on("error", (err, req, res) => {
  console.error("WebSSH2 proxy error:", err.message);
  if (res && !res.headersSent) {
    res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("WebSSH2 is starting or unavailable.");
  } else if (res && typeof res.end === "function") {
    res.end();
  }
});

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url || "/", "http://localhost").pathname;

  // ProductEcho-friendly health endpoint; exposes no application data.
  if (pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
    res.end("ok");
    return;
  }

  if (!isAuthorized(req)) {
    unauthorized(res);
    return;
  }

  proxy.web(req, res);
});

server.on("upgrade", (req, socket, head) => {
  if (!isAuthorized(req)) {
    socket.write(
      "HTTP/1.1 401 Unauthorized\r\n" +
      'WWW-Authenticate: Basic realm="WebSSH2 Gateway", charset="UTF-8"\r\n' +
      "Connection: close\r\n\r\n"
    );
    socket.destroy();
    return;
  }

  proxy.ws(req, socket, head);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Protected gateway listening on 0.0.0.0:${PORT}`);
});

// Start upstream WebSSH2 on loopback only; it is not directly exposed.
const child = spawn("node", ["dist/index.js"], {
  cwd: "/opt/webssh2",
  env: {
    ...process.env,
    WEBSSH2_LISTEN_IP: "127.0.0.1",
    WEBSSH2_LISTEN_PORT: String(INTERNAL_PORT),
    WEBSSH2_SSH_HOSTKEY_ENABLED: process.env.WEBSSH2_SSH_HOSTKEY_ENABLED || "true",
    WEBSSH2_SSH_HOSTKEY_MODE: process.env.WEBSSH2_SSH_HOSTKEY_MODE || "client",
    WEBSSH2_SSH_HOSTKEY_UNKNOWN_ACTION: process.env.WEBSSH2_SSH_HOSTKEY_UNKNOWN_ACTION || "prompt",
    WEBSSH2_AUTH_ALLOWED: process.env.WEBSSH2_AUTH_ALLOWED || "password,publickey,keyboard-interactive",
    WEBSSH2_HTTP_TRUST_PROXY: "true"
  },
  stdio: "inherit"
});

child.on("error", (err) => {
  console.error("Failed to start WebSSH2:", err);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  console.error(`WebSSH2 exited (code=${code}, signal=${signal})`);
  process.exit(code ?? 1);
});

function shutdown() {
  server.close();
  child.kill("SIGTERM");
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
