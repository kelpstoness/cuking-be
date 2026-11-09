# RESTful API Backend - Capstone Project

Backend REST API siap produksi yang dibangun menggunakan **Express.js**, **PostgreSQL**, **Knex.js**, **Redis**, dan **Docker** dengan arsitektur berlapis (*layered architecture*) berstandar industri.

---

## 🚀 Tech Stack

- **Runtime**: [Node.js](https://nodejs.org/) (v20+ / v24) - ES Modules (`import/export`)
- **Web Framework**: [Express.js](https://expressjs.com/)
- **Database**: [PostgreSQL](https://www.postgresql.org/)
- **Query Builder & Migration**: [Knex.js](https://knexjs.org/)
- **In-Memory Cache**: [Redis](https://redis.io/) via [ioredis](https://github.com/redis/ioredis)
- **Validation**: [Zod](https://zod.dev/)
- **Rate Limiting**: [express-rate-limit](https://express-rate-limit.mintlify.app/) + [rate-limit-redis](https://github.com/express-rate-limit/rate-limit-redis)
- **Testing**: [Vitest](https://vitest.dev/) & [Supertest](https://github.com/ladjs/supertest)
- **Containerization**: [Docker](https://www.docker.com/) & Docker Compose
- **Security & Logging**: Helmet, CORS, Morgan, Winston

---

## 📁 Struktur Folder (Industry Standard)

```text
BE/
├── database/                   # Migrasi & Seeder Database
│   ├── migrations/             # Skema tabel Knex
│   └── seeds/                  # Data awal database
├── tests/                      # Automated Testing Suite (Vitest + Supertest)
│   ├── integration/            # Integration / API Route Tests (health.test.js)
│   └── unit/                   # Unit Tests (apiResponse, appError, validate, service)
├── src/
│   ├── config/                 # Konfigurasi aplikasi & koneksi eksternal
│   │   ├── database.js         # Inisialisasi Knex instance
│   │   ├── env.js              # Manajemen env variables
│   │   └── redis.js            # Inisialisasi Redis client (ioredis)
│   ├── constants/              # HTTP Status & konstanta global
│   │   └── httpStatus.js
│   ├── controllers/            # Layer handler HTTP request & response
│   │   ├── health.controller.js
│   │   └── user.controller.js
│   ├── middlewares/            # Middleware kustom
│   │   ├── errorHandler.middleware.js # Global error handler
│   │   ├── notFound.middleware.js     # 404 handler
│   │   ├── rateLimiter.middleware.js  # Rate Limiter berbasis Redis
│   │   └── validate.middleware.js     # Request validator via Zod
│   ├── repositories/           # Data Access Layer (interaksi DB via Knex)
│   │   └── user.repository.js
│   ├── routes/                 # Routing endpoint API
│   │   ├── health.route.js
│   │   ├── index.js            # Router aggregator (/api/v1)
│   │   └── user.route.js
│   ├── services/               # Business Logic Layer & Redis Caching
│   │   └── user.service.js
│   ├── utils/                  # Utility & helper function
│   │   ├── apiResponse.js      # Standardized JSON response envelope
│   │   ├── appError.js         # Custom AppError class
│   │   └── logger.js           # Winston logger
│   ├── validations/            # Skema validasi request (Zod)
│   │   └── user.validation.js
│   ├── app.js                  # Setup Express & middleware global
│   └── server.js               # Entry point, koneksi DB/Redis & graceful shutdown
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile                  # Multi-stage Docker build
├── docker-compose.yml          # Setup service App, PostgreSQL, dan Redis
├── knexfile.js                 # Konfigurasi Knex
├── package.json
└── README.md
```

---

## 🛠️ Cara Menjalankan Aplikasi

### Opsi 1: Menggunakan Docker Compose (Direkomendasikan)

Semua service (API, PostgreSQL, Redis) akan dijalankan secara terisolasi di dalam container:

1. **Salin file konfigurasi environment:**
   ```bash
   cp .env.example .env
   ```

2. **Jalankan container via Docker Compose:**
   ```bash
   docker compose up -d --build
   ```

3. **Jalankan Migrasi & Seeder Database di container:**
   ```bash
   docker compose exec app npm run migrate:latest
   docker compose exec app npm run seed:run
   ```

4. **Matikan container jika sudah selesai:**
   ```bash
   docker compose down
   ```

---

### Opsi 2: Menjalankan Secara Lokal (Node.js di Host)

Jika PostgreSQL & Redis Anda sudah berjalan lokal (atau dijalankan via Docker):

1. **Jalankan hanya database & redis via Docker:**
   ```bash
   docker compose up -d postgres redis
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Salin `.env.example` ke `.env`:**
   ```bash
   cp .env.example .env
   ```
   *Pastikan `DB_HOST=localhost` dan `REDIS_HOST=localhost` di `.env`.*

4. **Jalankan migrasi & seed:**
   ```bash
   npm run migrate:latest
   npm run seed:run
   ```

5. **Jalankan server dalam mode development:**
   ```bash
   npm run dev
   ```

Aplikasi akan berjalan di `http://localhost:5000`.

---

## 📜 Skrip NPM yang Tersedia

| Command | Keterangan |
| :--- | :--- |
| `npm start` | Menjalankan server dalam mode produksi |
| `npm run dev` | Menjalankan server dalam mode development dengan nodemon |
| `npm test` | Menjalankan suite test (unit & integration testing) via Vitest |
| `npm run test:watch` | Menjalankan testing dalam mode interaktif watch |
| `npm run migrate:make <nama>` | Membuat file migration baru |
| `npm run migrate:latest` | Menjalankan seluruh migration database |
| `npm run migrate:rollback` | Rollback batch migration terakhir |
| `npm run seed:make <nama>` | Membuat file seeder baru |
| `npm run seed:run` | Mengisi data awal ke database |

---

## 📡 API Endpoints

Semua endpoint diawali dengan prefix `/api/v1`.

### 1. Health Check
- **`GET /api/v1/health`**
  - Mengecek status server, koneksi PostgreSQL, dan koneksi Redis.

### 2. User Management (CRUD dengan Caching)
- **`GET /api/v1/users?page=1&limit=10`**
  - Mengambil daftar user berhalaman (paginated).
- **`GET /api/v1/users/:id`**
  - Mengambil detail user (menggunakan Cache-Aside pattern via Redis).
- **`POST /api/v1/users`**
  - Membuat user baru.
  - Body:
    ```json
    {
      "name": "Alex Sander",
      "email": "alex@example.com",
      "bio": "Backend Engineer"
    }
    ```
- **`PUT /api/v1/users/:id`**
  - Mengupdate data user dan menghapus cache terkait di Redis.
- **`DELETE /api/v1/users/:id`**
  - Menghapus user dan menginvalidasi cache di Redis.

---

## 📦 Standar Response API

Format JSON seragam untuk seluruh endpoint:

### Sukses:
```json
{
  "success": true,
  "message": "User retrieved successfully",
  "data": {
    "id": 1,
    "name": "John Doe",
    "email": "john.doe@example.com",
    "bio": "Software Engineer & Open Source Enthusiast",
    "created_at": "2026-11-09T15:00:00.000Z",
    "updated_at": "2026-11-09T15:00:00.000Z"
  }
}
```

### Error / Validasi Gagal:
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "email",
      "message": "Invalid email address"
    }
  ]
}
```

