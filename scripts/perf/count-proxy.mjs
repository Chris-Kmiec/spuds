// Counting reverse proxy for the local Supabase API.
// Usage: node count-proxy.mjs <upstream e.g. http://127.0.0.1:44321> <listenPort>
// GET http://127.0.0.1:<listenPort>/__counts  -> JSON of {method path: count}
// POST http://127.0.0.1:<listenPort>/__reset   -> clears counts
import http from "node:http";
import { URL } from "node:url";
const [upstreamArg, portArg] = process.argv.slice(2);
const upstream = new URL(upstreamArg);
const port = Number(portArg);
const counts = new Map();
let latencyMs = 0; // POST /__latency/<ms>: delay every proxied response, to stand in for the distance between Vercel and Supabase
const bytes = new Map();
const server = http.createServer((req, res) => {
  req.on("error", () => {}); res.on("error", () => {});
  if (req.url === "/__counts") {
    const obj = Object.fromEntries([...counts.entries()].sort((a, b) => b[1] - a[1]));
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    res.setHeader("content-type", "application/json");
    const totalBytes = [...bytes.values()].reduce((a, b) => a + b, 0);
    return res.end(JSON.stringify({ total, totalBytes, latencyMs, counts: obj, bytes: Object.fromEntries(bytes) }, null, 2));
  }
  if (req.url === "/__reset") { counts.clear(); bytes.clear(); return res.end("ok"); }
  if (req.url.startsWith("/__latency/")) { latencyMs = Number(req.url.split("/")[2]) || 0; return res.end(`latency ${latencyMs}`); }
  const path = req.url.split("?")[0];
  // websocket upgrades are handled below; count plain requests here
  const key = `${req.method} ${path}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  const opts = { hostname: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers: { ...req.headers, host: upstream.host } };
  const p = http.request(opts, (ur) => {
    ur.on("data", (chunk) => bytes.set(key, (bytes.get(key) ?? 0) + chunk.length));
    const send = () => { res.writeHead(ur.statusCode, ur.headers); ur.pipe(res); };
    if (latencyMs > 0) { ur.pause(); setTimeout(() => { send(); ur.resume(); }, latencyMs); } else send();
  });
  p.on("error", (e) => { res.statusCode = 502; res.end(String(e)); });
  req.pipe(p);
});
server.on("upgrade", (req, socket, head) => {
  socket.on("error", () => {});
  const key = `WS ${req.url.split("?")[0]}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  const net = http.request({ hostname: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers: { ...req.headers, host: upstream.host } });
  net.on("upgrade", (ur, usock, uhead) => {
    usock.on("error", () => socket.destroy());
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n` + Object.entries(ur.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n") + "\r\n\r\n");
    if (uhead.length) socket.write(uhead);
    usock.pipe(socket); socket.pipe(usock);
  });
  net.on("error", () => socket.destroy());
  net.end(head);
});
server.listen(port, "127.0.0.1", () => console.log(`counting proxy on ${port} -> ${upstream}`));

process.on("uncaughtException", (e) => console.error("proxy error", e.code || e.message));
