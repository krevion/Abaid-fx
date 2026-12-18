const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const port = Number(process.env.PORT || 3000);
const ownerPassword = process.env.OWNER_PASSWORD;
const dataDir = process.env.RENDER ? "/var/data" : path.join(__dirname, ".data");
const eventsFile = path.join(dataDir, "events.json");
const reservationsFile = path.join(dataDir, "reservations.json");
const publicDir = __dirname;
const sessions = new Set();

fs.mkdirSync(dataDir, { recursive: true });
for (const file of [eventsFile, reservationsFile]) {
  if (!fs.existsSync(file)) fs.writeFileSync(file, "[]");
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return []; }
}

function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

function sendJson(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        request.destroy();
        reject(new Error("Request too large"));
      }
    });
    request.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(new Error("Invalid JSON")); }
    });
  });
}

function authenticated(request) {
  const token = request.headers.authorization?.replace(/^Bearer /, "");
  return Boolean(token && sessions.has(token));
}

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json"
};

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === "POST" && url.pathname === "/api/admin/login") {
    try {
      const body = await readBody(request);
      if (!ownerPassword || body.password !== ownerPassword) return sendJson(response, 401, { error: "Incorrect password." });
      const token = crypto.randomBytes(32).toString("hex");
      sessions.add(token);
      return sendJson(response, 200, { token });
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  }

  if (request.method === "GET" && url.pathname === "/api/events") {
    return sendJson(response, 200, readJson(eventsFile));
  }

  if (request.method === "POST" && url.pathname === "/api/events") {
    if (!authenticated(request)) return sendJson(response, 401, { error: "Unauthorized" });
    try {
      const event = await readBody(request);
      if (!event.title || !event.date || !event.location) return sendJson(response, 400, { error: "Missing event details" });
      const events = readJson(eventsFile);
      event.id = event.id || `event-${Date.now()}`;
      event.seats_taken = 0;
      event.capacity = Number(event.capacity) || 50;
      events.unshift(event);
      writeJson(eventsFile, events);
      return sendJson(response, 201, event);
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  }

  if (request.method === "GET" && url.pathname === "/api/reservations") {
    if (!authenticated(request)) return sendJson(response, 401, { error: "Unauthorized" });
    return sendJson(response, 200, readJson(reservationsFile));
  }

  if (request.method === "POST" && url.pathname === "/api/reservations") {
    try {
      const reservation = await readBody(request);
      if (!reservation.eventId || !reservation.name || !reservation.email || !reservation.phone) {
        return sendJson(response, 400, { error: "Missing reservation details" });
      }
      const reservations = readJson(reservationsFile);
      reservation.id = reservation.id || `RES-${Date.now()}`;
      reservation.createdAt = new Date().toISOString();
      reservations.unshift(reservation);
      writeJson(reservationsFile, reservations);

      const events = readJson(eventsFile);
      const event = events.find(item => item.id === reservation.eventId);
      if (event) event.seats_taken = Number(event.seats_taken || 0) + 1;
      writeJson(eventsFile, events);
      return sendJson(response, 201, reservation);
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return sendJson(response, 405, { error: "Method not allowed" });
  }

  let filePath = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(publicDir, filePath);
  if (!fullPath.startsWith(publicDir)) return sendJson(response, 403, { error: "Forbidden" });

  fs.stat(fullPath, (error, stats) => {
    if (error || !stats.isFile()) {
      response.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      response.end("<h1>404 - Page not found</h1>");
      return;
    }
    response.writeHead(200, { "Content-Type": mimeTypes[path.extname(fullPath)] || "application/octet-stream" });
    if (request.method === "HEAD") return response.end();
    fs.createReadStream(fullPath).pipe(response);
  });
});

server.listen(port, () => console.log(`Abaid FX running on port ${port}`));
