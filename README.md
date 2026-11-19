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
│   │   ├── auth.controller.js  # Controller autentikasi (register, login, me, dll)
│   │   ├── health.controller.js
│   │   └── user.controller.js
│   ├── middlewares/            # Middleware kustom
│   │   ├── auth.middleware.js         # JWT Authentication & RBAC Authorization
│   │   ├── errorHandler.middleware.js # Global error handler
│   │   ├── notFound.middleware.js     # 404 handler
│   │   ├── rateLimiter.middleware.js  # Rate Limiter berbasis Redis
│   │   └── validate.middleware.js     # Request validator via Zod
│   ├── repositories/           # Data Access Layer (interaksi DB via Knex)
│   │   └── user.repository.js
│   ├── routes/                 # Routing endpoint API
│   │   ├── auth.route.js       # Route autentikasi (/api/v1/auth)
│   │   ├── health.route.js
│   │   ├── index.js            # Router aggregator (/api/v1)
│   │   └── user.route.js
│   ├── services/               # Business Logic Layer & Redis Caching
│   │   ├── auth.service.js     # Logika bisnis autentikasi & password hashing
│   │   └── user.service.js
│   ├── utils/                  # Utility & helper function
│   │   ├── apiResponse.js      # Standardized JSON response envelope
│   │   ├── appError.js         # Custom AppError class
│   │   └── logger.js           # Winston logger
│   ├── validations/            # Skema validasi request (Zod)
│   │   ├── auth.validation.js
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

### 2. Authentication (`/api/v1/auth`)
- **`POST /api/v1/auth/register`** *(Rate limited: 10 req / 15 min)*
  - Mendaftarkan user baru (role default: `user`).
  - Body:
    ```json
    {
      "full_name": "Adopter Baru",
      "email": "adopter@example.com",
      "password": "password123",
      "whatsapp_number": "081234567890",
      "city_or_address": "Jakarta"
    }
    ```
- **`POST /api/v1/auth/login`** *(Rate limited: 10 req / 15 min)*
  - Login dan mendapatkan JWT Bearer Token.
  - Body:
    ```json
    {
      "email": "adopter@example.com",
      "password": "password123"
    }
    ```
- **`POST /api/v1/auth/google`** *(Rate limited: 10 req / 15 min)*
  - Login / Register instan menggunakan Google OAuth (Role: strictly `user`).
  - Frontend mengirimkan `id_token` dari Google Sign-In SDK (Google Identity Services / @react-oauth/google).
  - Body:
    ```json
    {
      "id_token": "eyJhbGciOiJSUzI1NiIsImtpZCI6..."
    }
    ```
  - Response: Mengembalikan profil user, short-lived access token (`15m`), dan mengeset `refresh_token` (`7d`) via `HttpOnly` cookie.
- **`POST /api/v1/auth/refresh`** *(Cookie: `refresh_token`)*
  - Menukar `refresh_token` (HttpOnly cookie) dengan Access Token baru + merotasi Refresh Token di Redis (*Refresh Token Rotation + Reuse Detection*).
- **`POST /api/v1/auth/verify-email`** *(Rate limited: 10 req / 15 min)*
  - Memverifikasi email user menggunakan OTP 6 digit dari Redis (`{ "email", "otp" }`).
- **`POST /api/v1/auth/resend-verification`** *(Rate limited: 10 req / 15 min)*
  - Mengirim ulang OTP 6 digit verifikasi email (`{ "email" }`).
- **`POST /api/v1/auth/forgot-password`** *(Rate limited: 10 req / 15 min)*
  - Mengirim OTP 6 digit reset password ke email yang sudah terverifikasi (`{ "email" }`).
- **`POST /api/v1/auth/reset-password`** *(Rate limited: 10 req / 15 min)*
  - Mereset password dengan OTP 6 digit (`{ "email", "otp", "new_password" }`) dan mencabut semua sesi refresh token aktif.
- **`GET /api/v1/auth/me`** *(Header: `Authorization: Bearer <token>`)*
  - Mengecek sesi & profil user yang sedang login.
- **`PUT /api/v1/auth/change-password`** *(Header: `Authorization: Bearer <token>`)*
  - Mengubah password user (`old_password`, `new_password`).
- **`POST /api/v1/auth/logout`** *(Header: `Authorization: Bearer <token>`)*
  - Menghapus sesi dan memasukkan token ke blacklist Redis.

### 3. User Profile & Management (`/api/v1/users`) - Protected & RBAC
- **`GET /api/v1/users/me`** *(Authenticated)*
  - Mengambil profil user yang sedang login.
- **`PUT /api/v1/users/me`** *(Authenticated)*
  - Memperbarui profil diri sendiri (`full_name`, `whatsapp_number`, `city_or_address`, `avatar_url`).
- **`PUT /api/v1/users/me/avatar`** *(Authenticated, Body: `form-data` key `avatar`)*
  - Upload foto avatar ke Cloudinary (maks 2MB, format JPEG/PNG/WebP/GIF, otomatis crop 500x500 & hapus foto lama di Cloudinary).
- **`GET /api/v1/users`** *(Admin only)*
  - Mengambil daftar user berhalaman (paginated).
- **`GET /api/v1/users/:id`** *(Authenticated)*
  - Mengambil detail user berdasarkan UUID.
- **`POST /api/v1/users`** *(Admin only)*
  - Membuat user baru langsung oleh admin.
- **`PUT /api/v1/users/:id`** *(Authenticated)*
  - Mengupdate data user.
- **`DELETE /api/v1/users/:id`** *(Admin only)*
  - Menghapus user.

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

