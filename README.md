# Strangler Fig Modernization Prototype

A runnable prototype demonstrating how to incrementally migrate a legacy retail monolith behind a single **Nginx API Gateway** using the **Strangler Fig Pattern**. The legacy monolith owns user management and v1 orders, while an extracted cloud-native microservice owns v2 orders and inventory. A browser dashboard calls every endpoint through a single gateway origin (`http://localhost:8080`, or `http://localhost:18080` when overriding `GATEWAY_PORT`).

## 1. Application Context & Migration Plan

### Architecture Diagram

```text
                        ┌──────────────────────────────────────────────┐
                        │   Legacy Monolith (legacy_service :3000)     │
                    ┌──▶│   • /api/users  (legacy envelope)            │
                    │   │   • /api/orders (legacy v1 envelope)         │
┌─────────┐         │   └──────────────────────────────────────────────┘
│ Browser │──:8080──┤
│  Client │  Nginx  │   ┌──────────────────────────────────────────────┐
└─────────┘ Gateway ├──▶│   Modern Microservice (modern_service :3000) │
                    │   │   • /api/orders/v2 (versioned data schema)   │
                    │   │   • /api/inventory (versioned data schema)   │
                    │   └──────────────────────────────────────────────┘
                    │
                    └──▶    / (Static Migration Status Dashboard)
```

> **Scope Boundary (Data Decoupling):** This prototype uses in-memory sample datasets to isolate routing, failure boundaries, and schema evolution. In a production cutover, extracting `orders/v2` while `orders` (v1) remains active requires **Change Data Capture (Debezium / AWS DMS)** or a **Transactional Outbox** to keep the legacy database and modern microservice datastore synchronized without hazardous dual-writes. See [`AUDIT.md`](./AUDIT.md) for the full production data-decoupling diagram.

### Phased Modernization Roadmap

1. **Phase 1 — Ingress Proxy Setup:** Place an Nginx reverse proxy in front of the monolith without altering backend business logic. Standardize TLS termination, request IDs (`X-Request-Id`), access logging, health checks (`/health`), and path-based routing. Verify parity and instant rollback capability.
2. **Phase 2 — Domain Extraction & Data Decoupling:** Identify bounded contexts and extract domains incrementally behind the proxy (starting with lower-risk domains like `inventory`, followed by versioned `orders/v2`). Introduce independent data ownership backed by CDC replication (Debezium or AWS DMS) and idempotent consumers rather than naive dual-writes.
3. **Phase 3 — Monolith Decommissioning:** Migrate remaining domains (`users`, legacy `orders`) after verifying parity and operational readiness. Freeze legacy writes, reconcile and archive historical data, observe a rollback window, and retire the legacy container and routes.

### Migration & Modernization Tool Evaluation

| Migration Need | Evaluated Tool | Strengths | Trade-Offs & Architectural Fit |
| :--- | :--- | :--- | :--- |
| **Database Change Capture (CDC)** | **AWS Database Migration Service (DMS)** | Managed service supporting homogeneous and heterogeneous migrations with ongoing replication. | Requires verifying engine/LOB compatibility and monitoring replication lag. Best when managed operations are preferred. |
| **Database Change Capture (CDC)** | **Debezium** | Open-source log-based CDC connectors (typically via Kafka Connect) emitting row-level change events. | Requires operating Kafka/Connect infrastructure and schema evolution. Best for event-driven microservice architectures. |
| **Server Lift-and-Shift** | **AWS Application Migration Service (MGN)** | Block-level server replication for rapid datacenter exit and rehosting onto EC2. | Rehosts VMs as-is; does **not** decompose monolithic code into microservices. Useful only as an interim hosting step. |
| **Service Packaging & Isolation** | **Docker & Docker Compose** | Packages runtimes and dependencies into immutable, isolated containers with repeatable local/CI networking. | Containerizing a monolith does not decouple its internal domains; orchestration and observability are still required. |

---

## 2. Setup & Execution Guide

### Prerequisites
* Docker Desktop (or Docker Engine with the Compose plugin)
* PowerShell or Bash terminal

### Launch the Stack
From the repository root, build and start the gateway, legacy monolith, and modern microservice:

```powershell
docker compose up --build
```

*(Optional)* If host port `8080` is already occupied on your machine, override `GATEWAY_PORT` in the same terminal session before starting Compose:

```powershell
$env:GATEWAY_PORT = "18080"
docker compose up --build
```

Open the dashboard at **[http://localhost:8080](http://localhost:8080)** (or `http://localhost:18080` if overridden).

### Test Legacy & Modernized Endpoints Through the Gateway
All client requests hit the single gateway origin—clients never connect directly to port `3000`:

```powershell
# Legacy Monolith routes
curl.exe -i http://localhost:8080/api/users
curl.exe -i http://localhost:8080/api/orders

# Modernized Microservice routes
curl.exe -i http://localhost:8080/api/orders/v2
curl.exe -i http://localhost:8080/api/inventory
```

### Simulate Service Fault Isolation (Negative Test)
1. In a second terminal tab, stop the legacy monolith container while leaving the gateway and modern service running:
   ```powershell
   docker stop legacy_service
   ```
2. Click **Run all checks** in the dashboard (or run `curl.exe -i` against all four routes):
   * `/api/users` and `/api/orders` fail fast with **`HTTP 502 Bad Gateway`**.
   * `/api/orders/v2` and `/api/inventory` continue returning **`HTTP 200 OK`** with zero degradation.
3. Restart the legacy container and verify automatic DNS recovery without restarting Nginx:
   ```powershell
   docker start legacy_service
   ```
4. Tear down all containers and networks when finished:
   ```powershell
   docker compose down
   ```

---

## 3. AI Disclosure & Prompt Appendix

### AI Tools Used
* **GitHub Copilot (VS Code Agent):** Generated the initial Docker Compose stack, Node.js mock services, Nginx configuration, dashboard UI, and baseline modernization assessment.
* **Gemini:** Conducted an enterprise architecture and QA audit of Copilot's generated output, identifying production edge cases and generating patches documented in [`AUDIT.md`](./AUDIT.md).

### Exact Initial Prompt Submitted to Copilot
> Act as an Enterprise Cloud Architect and Application Modernization specialist. I need to modernize a legacy on-premise monolithic web application using the Strangler Fig Pattern and containerized microservices.
>
> The Legacy Context:
> - Monolithic backend running user management, product catalog, and order processing in a single codebase with a shared database.
> - High deployment risk: deploying a small fix to the catalog risks breaking order checkout.
>
> The Assignment Deliverables:
> 1. Modernization & Migration Assessment:
>    - A phased modernization roadmap (Phase 1: Ingress proxy setup, Phase 2: Domain extraction, Phase 3: Monolith decommissioning).
>    - Evaluation of at least two migration tools (e.g., AWS DMS / Debezium for database sync, AWS Application Migration Service / Docker for containerization).
> 2. Working Strangler Fig Prototype (Node.js, Python, or Go via Docker Compose):
>    - Service A (Legacy Monolith): Serves /api/users and /api/orders (legacy implementation with simulated legacy response format).
>    - Service B (Modern Microservice): Serves modernized, optimized endpoints (e.g., /api/orders v2 or /api/inventory with faster response times and updated JSON schema).
>    - Service C (API Gateway / Reverse Proxy): An Nginx, Traefik, or lightweight gateway listening on a single public port (e.g., :8080) that transparently routes legacy traffic to Service A and migrated domain paths to Service B.
> 3. Minimal Frontend or Dashboard:
>    - A web dashboard or client page that issues requests to the single gateway and displays whether each response was served by the 'Legacy Monolith' or the 'Modernized Microservice', including response latency.
>
> Provide the Docker Compose file, API gateway configuration, application source code for both services, and step-by-step setup commands.

### AI Output Audit: What Worked vs. Manual Patches Applied
* **What the AI Produced Correctly:**
  * Avoided the "big bang" rewrite anti-pattern by isolating traffic behind a single Nginx reverse proxy.
  * Explicitly warned against dual-writes in the migration assessment in favor of single-writer domain ownership and CDC.
  * Built a clean, dependency-free Node.js + Nginx Docker Compose prototype with a configurable host port (`GATEWAY_PORT`).
* **Flaws Caught & Manually Patched (Full details in [`AUDIT.md`](./AUDIT.md)):**
  1. **Stale Docker DNS Caching in Nginx:** Copilot hardcoded `proxy_pass http://legacy:3000;` without a `resolver`, causing Nginx to cache dead container IPs across restarts and wait up to 60s on timeouts. **Fix:** Added `resolver 127.0.0.11 valid=10s;`, variable-based upstreams, and `proxy_connect_timeout 2s;`.
  2. **Brittle Exact-Match Routing:** Copilot used `location = /api/users`, causing sub-paths like `/api/users/101` to 404. **Fix:** Switched to longest-prefix matching (`location /api/orders/v2`, `location /api/users`) and added `X-Gateway-Route` observability headers.
  3. **Frontend HTML `502` Parsing Crash:** `index.html` called `response.json()` before checking `response.ok`, crashing when Nginx returned an HTML `502 Bad Gateway` page during fault isolation. **Fix:** Checked `response.ok` first and added color-coded status badges and mobile viewport rules.
  4. **Missing Explicit Container Names:** Added `container_name: legacy_service`, `modern_service`, and `api_gateway` in `compose.yaml` so CLI fault-isolation commands (`docker stop legacy_service`) run predictably.
  5. **Database Decoupling Diagram:** Documented the CDC / Transactional Outbox boundary between legacy and modern datastores in the architecture diagram and `AUDIT.md`.

---

## 4. QA Test Summary

- [x] **1. Transparent Ingress Routing Verification:** Requests to `/api/users` and `/api/orders` route through Nginx to `legacy_service` (`200 OK`, `X-Gateway-Route: legacy-monolith`), while `/api/orders/v2` and `/api/inventory` route to `modern_service` (`200 OK`, `X-Gateway-Route: modern-microservice`).
- [x] **2. Fault Isolation & Decoupling Test:** Stopping `legacy_service` (`docker stop legacy_service`) causes legacy routes to fail fast with a clean `502 Bad Gateway` while modernized routes continue serving `200 OK` with zero degradation; restarting `legacy_service` restores full routing automatically.
- [x] **3. UI & Responsive Design:** Dashboard renders cleanly across desktop (`1920x1080`) and mobile viewports with distinct color-coded badges differentiating legacy, modern, and unreachable routes.
- [x] **4. Browser Console & Gateway Health:** Chrome DevTools Network tab confirms all requests resolve against the single gateway origin with zero CORS workarounds and zero unhandled Console exceptions.

---

## Project Layout

```text
.
├── AUDIT.md             # Detailed AI architecture & code audit report
├── README.md            # Migration plan, setup guide, prompt log & QA summary
├── compose.yaml         # Multi-container orchestration (gateway, legacy, modern)
├── gateway/
│   ├── Dockerfile
│   ├── nginx.conf       # Reverse proxy rules, dynamic DNS resolver & timeouts
│   └── index.html       # Responsive Strangler Fig migration status dashboard
├── legacy/
│   ├── Dockerfile
│   └── server.js        # Legacy Monolith service (/api/users, /api/orders)
└── modern/
    ├── Dockerfile
    └── server.js        # Modern Microservice (/api/orders/v2, /api/inventory)
```