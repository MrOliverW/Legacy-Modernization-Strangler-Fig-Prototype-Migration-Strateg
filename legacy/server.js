const http = require("node:http");

const port = Number(process.env.PORT || 3000);
const users = [
  { user_id: 101, full_name: "Avery Chen", account_status: "ACTIVE" },
  { user_id: 102, full_name: "Morgan Patel", account_status: "ACTIVE" }
];
const orders = [
  { order_id: 7001, user_id: 101, order_status: "SHIPPED", total_cents: 4599 },
  { order_id: 7002, user_id: 102, order_status: "PROCESSING", total_cents: 1299 }
];

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

http.createServer((request, response) => {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return sendJson(response, 405, { status: "ERROR", error: "Method not allowed", source: "Legacy Monolith" });
  }

  const path = new URL(request.url, "http://localhost").pathname;
  const payload = path === "/api/users" ? users : path === "/api/orders" ? orders : null;
  if (!payload) {
    return sendJson(response, 404, { status: "ERROR", error: "Not found", source: "Legacy Monolith" });
  }

  const delayMs = path === "/api/orders" ? 120 : 80;
  setTimeout(() => {
    sendJson(response, 200, {
      status: "OK",
      payload,
      source: "Legacy Monolith",
      generated_at: new Date().toLocaleString("en-US")
    });
  }, delayMs);
}).listen(port, "0.0.0.0", () => {
  console.log(`Legacy monolith listening on ${port}`);
});
