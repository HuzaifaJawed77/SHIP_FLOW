# 🚢 ShipFlow

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)


**Order Management & Inventory Control API**

*A production-inspired backend system that goes beyond basic CRUD —*
*built to solve real engineering problems with real solutions.*

</div>

---

## 🧠 The Engineering Problems I Solved

Most beginner e-commerce projects ignore the hard problems. I didn't.

| Problem | Solution Applied |
|---|---|
| Two users buying the last item simultaneously | Redis distributed lock + PostgreSQL `SELECT FOR UPDATE` inside a transaction |
| Partial checkout leaving inconsistent DB state | Prisma ACID transaction — all steps commit or all rollback |
| Slow product queries as data grows | Strategic B-tree indexing designed from actual query patterns |
| Cart data lost on page refresh | Redis hash storage with 7-day TTL auto-expiry |
| Abandoned orders blocking inventory forever | Cron job auto-cancels stale PENDING orders and restores stock |
| No accountability for who changed what | Audit log system — every action recorded with old/new values |
| Seller accessing another seller's data | Ownership validation on every seller-scoped route |
| Environment inconsistency across machines | Docker Compose — one command runs the entire stack anywhere |

---

## 🔄 Order Lifecycle

```
  Cart (Redis)
      │
      ▼ POST /orders/checkout
  ┌─────────────────────────────────────────────┐
  │  Checkout Engine                            │
  │  1. Acquire Redis distributed lock          │
  │  2. SELECT ... FOR UPDATE  (row lock)       │
  │  3. Validate stock for every item           │
  │  4. Decrement stock atomically              │
  │  5. Create Order + Items + Payment          │
  │     (All inside one Prisma transaction)     │
  │  6. COMMIT or ROLLBACK                      │
  └─────────────────────────────────────────────┘
      │
      ▼
  PENDING ──── payment failed ──────────────────────────┐
      │                                                  │
      ▼ payment confirmed                                ▼
  CONFIRMED ──── cancelled (PENDING/CONFIRMED only) ► CANCELLED
      │                                              (stock auto-restored)
      ▼ warehouse picks
  PROCESSING
      │
      ▼ dispatched
  SHIPPED
      │
      ▼ received
  DELIVERED ✓
```

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Runtime** | Node.js + Express | API server, routing, middleware |
| **Database** | PostgreSQL | ACID compliance, relational integrity |
| **ORM** | Prisma 7 | Schema management, migrations, type-safe queries |
| **Cache & Locks** | Redis (ioredis) | Cart, caching, distributed locks, token storage |
| **Auth** | JWT (Access + Refresh) | Stateless auth with token rotation |
| **Security** | bcrypt + Helmet.js | Password hashing, HTTP security headers |
| **Validation** | express-validator | Input sanitization before DB operations |
| **Rate Limiting** | express-rate-limit | Brute force and abuse prevention |
| **Email** | Nodemailer | Order confirmations, password reset |
| **Scheduler** | node-cron | Automated background business logic |
| **Containers** | Docker + Docker Compose | Full stack containerization |

---

## 🐳 Docker Setup

The entire stack — app, PostgreSQL, and Redis — runs with a single command. No local installations needed.

```bash
# Start everything
docker compose up --build

# Run migrations inside container
docker compose exec app npx prisma migrate dev --name init

# Stop everything
docker compose down
```

**What Docker Compose spins up:**

```
shipflow_app       → Node.js API    → http://localhost:5000
shipflow_postgres  → PostgreSQL 16  → port 5432
shipflow_redis     → Redis 7        → port 6379
```

Data persists across restarts via named Docker volumes (`postgres_data`, `redis_data`).

**Health checks** ensure the app only starts after PostgreSQL and Redis are fully ready — no race conditions on startup.

---

## 📡 API Sample Responses

<details>
<summary><b>POST</b> &nbsp; <code>/api/v1/auth/login</code> &nbsp;—&nbsp; Login and receive tokens</summary>

**Request:**
```json
{
  "email": "huzaifa@gmail.com",
  "password": "123456"
}
```

**Response `200`:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "b3d2f1a0-12cd-4e56-a789-0bc1de234567",
      "name": "Huzaifa Jawed",
      "email": "huzaifa@gmail.com",
      "role": "CUSTOMER"
    }
  }
}
```

**Error `401`:**
```json
{
  "success": false,
  "message": "Invalid email or password"
}
```
</details>

<details>
<summary><b>POST</b> &nbsp; <code>/api/v1/orders/checkout</code> &nbsp;—&nbsp; Place order (concurrency-safe)</summary>

**Request:**
```json
{
  "shippingAddress": "123 Main Street, Karachi, Pakistan"
}
```

**Response `201`:**
```json
{
  "success": true,
  "message": "Order placed successfully",
  "data": {
    "orderId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "totalAmount": "1999.98",
    "status": "PENDING",
    "itemCount": 2
  }
}
```

**Error `409` — concurrent order conflict:**
```json
{
  "success": false,
  "message": "A product is being processed by another user. Please try again."
}
```

**Error `400` — out of stock:**
```json
{
  "success": false,
  "message": "\"iPhone 15 Pro\" is out of stock. Only 0 left."
}
```
</details>

<details>
<summary><b>GET</b> &nbsp; <code>/api/v1/products?search=iphone&page=1&limit=10</code> &nbsp;—&nbsp; Search products</summary>

**Response `200`:**
```json
{
  "success": true,
  "message": "Products fetched (cached)",
  "data": {
    "total": 3,
    "page": 1,
    "totalPages": 1,
    "products": [
      {
        "id": "uuid-here",
        "name": "iPhone 15 Pro",
        "price": "999.99",
        "stock": 48,
        "category": { "name": "Electronics" },
        "seller": { "name": "Tech Store" }
      }
    ]
  }
}
```
> `"cached"` in the message confirms Redis served this response — not the database.
</details>

<details>
<summary><b>GET</b> &nbsp; <code>/api/v1/cart</code> &nbsp;—&nbsp; View cart from Redis</summary>

**Response `200`:**
```json
{
  "success": true,
  "message": "Cart fetched",
  "data": {
    "items": [
      {
        "productId": "uuid-product-1",
        "name": "iPhone 15 Pro",
        "price": "999.99",
        "quantity": 2,
        "subtotal": "1999.98",
        "inStock": true
      }
    ],
    "total": "1999.98",
    "itemCount": 1
  }
}
```
</details>

<details>
<summary><b>PUT</b> &nbsp; <code>/api/v1/inventory/:productId/adjust</code> &nbsp;—&nbsp; Adjust stock</summary>

**Request:**
```json
{
  "quantity": 100,
  "type": "INCREASE",
  "reason": "Restocked from supplier"
}
```

**Response `200`:**
```json
{
  "success": true,
  "message": "Stock adjusted",
  "data": {
    "productId": "uuid-here",
    "previousStock": 20,
    "newStock": 120,
    "change": "+100"
  }
}
```

**Error `403` — seller accessing another seller's product:**
```json
{
  "success": false,
  "message": "Not authorized. You can only adjust stock of your own products."
}
```
</details>

<details>
<summary><b>GET</b> &nbsp; <code>/api/v1/admin/analytics</code> &nbsp;—&nbsp; Platform analytics</summary>

**Response `200`:**
```json
{
  "success": true,
  "message": "Analytics fetched",
  "data": {
    "overview": {
      "totalOrders": 1240,
      "totalRevenue": "98450.75",
      "totalUsers": 320,
      "totalProducts": 85,
      "lowStockCount": 7
    },
    "ordersByStatus": [
      { "status": "DELIVERED", "_count": { "status": 890 } },
      { "status": "PENDING",   "_count": { "status": 145 } }
    ],
    "bestSellers": [
      {
        "_sum": { "quantity": 342 },
        "product": { "name": "iPhone 15 Pro", "price": "999.99" }
      }
    ],
    "dailySales": [
      { "date": "2024-01-15", "total_orders": 48, "revenue": 9823.50 }
    ]
  }
}
```
</details>

<details>
<summary><b>GET</b> &nbsp; <code>/api/v1/admin/audit-logs</code> &nbsp;—&nbsp; Full audit trail</summary>

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "total": 5840,
    "logs": [
      {
        "action": "ORDER_CREATED",
        "entityType": "ORDER",
        "oldValue": null,
        "newValue": { "totalAmount": "1999.98", "itemCount": 2 },
        "ipAddress": "192.168.1.1",
        "createdAt": "2024-01-15T10:30:00Z",
        "user": { "name": "Huzaifa Jawed", "email": "huzaifa@gmail.com" }
      },
      {
        "action": "STOCK_ADJUSTED",
        "entityType": "PRODUCT",
        "oldValue": { "stock": 20 },
        "newValue": { "stock": 120 },
        "createdAt": "2024-01-15T09:15:00Z",
        "user": { "name": "Warehouse Manager" }
      }
    ]
  }
}
```
</details>

---

## ✨ System Features

### 🔐 Authentication & Security
- JWT access token (15 min) + refresh token rotation (7 days)
- HTTP-only cookie for refresh token — XSS protection
- bcrypt password hashing
- Rate limiting — 5 login attempts, 100 global requests per 15 min
- Forgot password — Redis token with 15 min expiry, single use only
- Helmet.js security headers on every response

### 👥 Role-Based Access Control
```
CUSTOMER          →  Browse, cart, checkout, own orders
SELLER            →  Own products only, own inventory only
WAREHOUSE_MANAGER →  Update shipping status, adjust any stock
ADMIN             →  Full platform — users, analytics, audit logs
```

### 🛒 Redis Cart System
- Stored as Redis hash: `cart:userId → { productId: quantity }`
- 7-day TTL — auto expires, zero cleanup code needed
- Stock validated on item add, not just at checkout

### 📦 Concurrency-Safe Checkout
```
Redis lock acquired → PostgreSQL FOR UPDATE → Transaction BEGIN
  → validate stock → decrement stock → create order/items/payment/notification
Transaction COMMIT → cart cleared → email sent → locks released
```
If anything fails → automatic rollback, stock untouched.

### 📊 Redis Caching
- Product detail cached for 1 hour
- Cache invalidated automatically on any product update
- Cache-aside pattern: check Redis → miss → query DB → store in Redis

### 📋 Audit Log System
Every important action records: who, what, old value, new value, when, IP address.

### 📈 Admin Analytics
PostgreSQL aggregations — revenue, orders by status, top 10 sellers, 30-day daily sales.

### ⏰ Background Jobs
| Job | Schedule | Purpose |
|---|---|---|
| Low stock check | Every hour | Alerts sellers ≤ threshold |
| Stale order cancel | Daily midnight | Auto-cancels PENDING > 24h, restores stock |
| Notification cleanup | Weekly | Deletes old read notifications |

---

## 🗄️ Database Design

### Indexing Strategy
Indexes designed from actual query patterns — not added blindly:

```prisma
model Product {
  @@index([categoryId, isActive])    // active products in category
  @@index([sellerId, isActive])      // seller's active listings
  @@index([name])                    // search
}
model Order {
  @@index([userId, status])          // my orders by status
  @@index([userId, createdAt])       // my orders by date
}
model AuditLog {
  @@index([userId, createdAt])       // user activity timeline
  @@index([entityType, action])      // filter by what happened
}
```

### Concurrency Fields
```prisma
model Product {
  version Int @default(0)  // Optimistic locking — bumped on every update
}
```

Schema follows **3NF normalization** — no redundant data, foreign keys enforced everywhere.

---

## 📁 Project Structure

```
shipflow/
├── src/
│   ├── config/
│   │   ├── db.js                  # Prisma 7 + PrismaPg adapter
│   │   └── redis.js               # ioredis with retry strategy
│   ├── controllers/
│   │   ├── authController.js      # Register, login, refresh, reset
│   │   ├── productController.js   # CRUD + Redis cache + invalidation
│   │   ├── cartController.js      # Redis hash cart operations
│   │   ├── orderController.js     # Checkout with locks + transactions ⭐
│   │   ├── paymentController.js   # Simulated payment + rollback
│   │   ├── inventoryController.js # Stock management + ownership check
│   │   ├── notificationController.js
│   │   └── adminController.js     # Analytics + audit logs
│   ├── middleware/
│   │   ├── authMiddleware.js      # protect (JWT) + authorize (RBAC)
│   │   ├── errorMiddleware.js     # Global Prisma + JWT error mapping
│   │   └── rateLimitMiddleware.js # Per-endpoint rate limits
│   ├── utils/
│   │   ├── lockUtils.js           # Redis distributed lock ⭐
│   │   ├── cacheUtils.js          # Redis get/set/del/pattern
│   │   ├── auditUtils.js          # Audit log helper
│   │   └── emailUtils.js          # Nodemailer templates
│   ├── jobs/
│   │   ├── lowStockJob.js
│   │   ├── cancelStaleOrdersJob.js
│   │   └── cleanNotificationsJob.js
│   └── server.js
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── prisma.config.js
├── .env.example
└── README.md
```

---

## ⚙️ Getting Started

### Option A — Docker (Recommended)
```bash
git clone https://github.com/HuzaifaJawed77/shipflow.git
cd shipflow
cp .env.example .env        # fill in JWT secrets and email credentials
docker compose up --build
docker compose exec app npx prisma migrate dev --name init
```
Everything runs automatically. No local PostgreSQL or Redis needed.

### Option B — Local Development
```bash
git clone https://github.com/HuzaifaJawed77/shipflow.git
cd shipflow
npm install
cp .env.example .env        # set DATABASE_URL and REDIS_URL to localhost
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

**Base URL:** `http://localhost:5000/api/v1`

---

## 📡 API Reference

| Module | Method | Endpoint | Access |
|---|---|---|---|
| **Auth** | POST | `/auth/register` `/auth/login` `/auth/logout` `/auth/refresh-token` `/auth/forgot-password` `/auth/reset-password/:token` | Public/Mixed |
| | PUT | `/auth/change-password` | User |
| **Users** | GET/PUT/DELETE | `/users/me` | User |
| **Products** | GET | `/products` `/products/:id` | Public |
| | POST/PUT/DELETE | `/products` `/products/:id` | Seller/Admin |
| **Cart** | GET/POST/PUT/DELETE | `/cart` `/cart/add` `/cart/update` `/cart/remove/:id` `/cart/clear` | Customer |
| **Orders** | POST | `/orders/checkout` | Customer |
| | GET | `/orders/my-orders` `/orders/:id` | User |
| | PUT | `/orders/:id/status` | Warehouse/Admin |
| | POST | `/orders/:id/cancel` | User/Admin |
| | GET | `/orders` | Admin |
| **Payments** | GET | `/payments/:orderId` | User |
| | POST | `/payments/:orderId/confirm` `/payments/:orderId/fail` | Customer |
| **Inventory** | GET | `/inventory/low-stock` `/inventory/:id/movements` | Warehouse/Admin/Seller |
| | PUT | `/inventory/:id/adjust` | Warehouse/Admin |
| **Notifications** | GET | `/notifications` | User |
| | PUT | `/notifications/read-all` `/notifications/:id/read` | User |
| **Admin** | GET | `/admin/analytics` `/admin/users` `/admin/audit-logs` `/admin/categories` | Admin |
| | PUT | `/admin/users/:id/suspend` | Admin |
| | POST | `/admin/categories` | Admin |

---

## 🧠 DBMS & Backend Concepts Applied

Built alongside a Database Management Systems course — concepts learned in theory, applied directly in production-style code:

| Concept | Where Applied |
|---|---|
| **Row-level locking** | `SELECT ... FOR UPDATE` in checkout transaction |
| **Optimistic locking** | `version` field on Product table |
| **ACID transactions** | Checkout, cancellation, payment failure flows |
| **B-tree indexing** | Products, Orders, AuditLog — query-pattern driven |
| **3NF normalization** | Entire schema design |
| **SQL aggregations** | Admin analytics dashboard |
| **Foreign key constraints** | All table relationships with cascade rules |
| **Connection pooling** | Prisma manages PostgreSQL connection pool |
| **Cache-aside pattern** | Redis product caching with smart invalidation |
| **Distributed locking** | Redis NX atomic operations for race conditions |

---

## 🔭 Future Improvements

- **BullMQ** — Move email and notifications to async job queue
- **Stripe** — Replace simulated payment with real gateway
- **WebSockets** — Real-time order tracking via Socket.io
- **Jest** — Unit and integration test coverage
- **GitHub Actions** — CI/CD pipeline for automated testing and deployment
- **Nginx** — Reverse proxy in front of the Docker stack

---

<div align="center">
  <p>Built with 💙 by <a href="https://github.com/HuzaifaJawed77">Huzaifa Jawed</a></p>
  <p><i>Second project in my backend development journey.</i></p>
</div>
