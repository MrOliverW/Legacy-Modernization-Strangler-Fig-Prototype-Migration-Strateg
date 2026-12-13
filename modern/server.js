const http = require("node:http");

const port = Number(process.env.PORT || 3000);
const orders = [
  { id: "ord_7001", customerId: "usr_101", status: "shipped", total: { amount: 45.99, currency: "USD" } },
  { id: "ord_7002", customerId: "usr_102", status: "processing", total: { amount: 12.99, currency: "USD" } }
];
const inventory = [
  { sku: "SKU-RED-01", name: "Red jacket", available: 24 },
  { sku: "SKU-BLU-02", name: "Blue shirt", available: 51 }
];

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

http.createServer((request, response) => {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return sendJson(response, 405, { error: "Method not allowed", source: "Modern Microservice" });
  }

  const path = new URL(request.url, "http://localhost").pathname;
  let data;
  if (path === "/api/orders/v2") data = orders;
  else if (path === "/api/inventory") data = inventory;
  else return sendJson(response, 404, { error: "Not found", source: "Modern Microservice" });

  setTimeout(() => {
    sendJson(response, 200, {
      data,
      meta: { version: "2", generatedAt: new Date().toISOString() },
      source: "Modern Microservice"
    });
  }, 15);
}).listen(port, "0.0.0.0", () => {
  console.log(`Modern service listening on ${port}`);
});
