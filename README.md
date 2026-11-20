# Bilik Kucing — Cat Cafe & Eatery (Backend REST API)

Backend REST API siap produksi untuk platform **Bilik Kucing — Cat Cafe & Eatery**, dibangun menggunakan **Express.js**, **PostgreSQL**, **Knex.js**, **Redis**, **Cloudinary**, **Nodemailer**, dan **Docker** dengan arsitektur berlapis (*Layered Architecture*) berstandar industri.

---

## 🚀 Tech Stack

- **Runtime**: [Node.js](https://nodejs.org/) (v20+ / v24) — ES Modules (`import/export`)
- **Web Framework**: [Express.js](https://expressjs.com/)
- **Database**: [PostgreSQL 16](https://www.postgresql.org/)
- **Query Builder & Migration**: [Knex.js](https://knexjs.org/)
- **In-Memory Cache & Session Store**: [Redis 7](https://redis.io/) via [ioredis](https://github.com/redis/ioredis)
- **Authentication & OAuth**:
  - JWT Access Token (`15m`) & `HttpOnly` Refresh Token (`7d`) via [`jsonwebtoken`](https://github.com/auth0/node-jsonwebtoken) + [`cookie-parser`](https://github.com/expressjs/cookie-parser)
  - Password Hashing via [`bcryptjs`](https://github.com/dcodeIO/bcrypt.js)
  - Google OAuth 2.0 via [`google-auth-library`](https://github.com/googleapis/google-auth-library-nodejs)
- **Cloud Image Storage**: [Cloudinary](https://cloudinary.com/) + [Multer](https://github.com/expressjs/multer) (Memory Storage)
- **Email & Transactional OTP**: [Nodemailer](https://nodemailer.com/) (HTML & Plain-Text MIME sesuai *Design Guide Bilik Kucing*)
- **Validation**: [Zod](https://zod.dev/)
- **Rate Limiting**: [express-rate-limit](https://express-rate-limit.mintlify.app/) + [rate-limit-redis](https://github.com/express-rate-limit/rate-limit-redis) (Configurable via `.env`)
- **Testing**: [Vitest](https://vitest.dev/) & [Supertest](https://github.com/ladjs/supertest) (**8 test suites / 58 tests**)
- **Containerization**: [Docker](https://www.docker.com/) & Docker Compose
- **Security & Logging**: Helmet, CORS, Morgan, Winston

---

## 🌟 Fitur Utama yang Sudah Diimplementasikan

1. **Alur Registrasi & Verifikasi Email Ketat (6-Digit OTP)**:
   - Registrasi manual (`POST /api/v1/auth/register`) menyimpan user dengan `is_email_verified: false` dan **tidak langsung mengeluarkan token** sampai email diverifikasi.
   - Mengirimkan OTP 6 digit ke email (disimpan di Redis `otp:verify:<email>` dengan TTL **10 menit**).
   - Dilengkapi **cooldown 60 detik per email** di Redis (`otp:cooldown:*`) pada pengiriman ulang OTP & forgot password untuk mencegah spam inbox (mengembalikan `retry_after_seconds`).
2. **Refresh Token Rotation & Reuse Detection**:
   - Access Token berumur pendek (`15m`) dikirim melalui JSON body, sedangkan Refresh Token (`7d`) disimpan di **`HttpOnly` cookie** (`path: '/api/v1/auth'`) dan dicatat di Redis (`rt:<userId>:<jti>`) untuk mendukung *multi-device login*.
   - Setiap `POST /api/v1/auth/refresh` merotasi Refresh Token lama. Jika token lama yang sudah terpakai digunakan kembali (*Reuse Detection*), seluruh sesi aktif user tersebut di semua perangkat langsung dicabut (`SCAN` + `DEL`).
3. **Google OAuth 2.0 (Khusus Role `user`)**:
   - Memverifikasi Google `id_token` secara kriptografis, otomatis mendaftarkan user baru dengan `role: 'user'` dan `is_email_verified: true`.
4. **Upload Gambar Reusable ke Cloudinary**:
   - Upload avatar (`PUT /api/v1/users/me/avatar`) memvalidasi tipe file (JPEG/PNG/WebP/GIF, maks 2MB), otomatis crop `500x500` WebP fokus wajah (`gravity: 'face'`), menghapus avatar lama di Cloudinary, dan menginvalidasi cache profil di Redis.
5. **Template Email Transaksional Resmi Bilik Kucing**:
   - Mengikuti *Design Guideline Bilik Kucing (Digital - 2024)* lengkap dengan logo resmi inline (`cid:bilik-kucing-logo`), kompatibilitas Outlook Desktop (MSO), dark mode, ergonomi copy-paste OTP satu baris, `aria-label` per digit untuk screen reader, serta fallback `text/plain`.

---

## 📁 Struktur Folder (Industry Standard)

```text
BE/
├── database/                   # Migrasi & Seeder Database
│   ├── migrations/
│   │   ├── 20261109000000_create_users_table.js
│   │   └── 20261119000001_add_is_email_verified_to_users.js
│   └── seeds/
│       └── 01_seed_users.js    # Data awal user & admin Bilik Kucing
├── tests/                      # Automated Testing Suite (Vitest + Supertest)
│   ├── integration/
│   │   ├── auth.test.js        # Integration tests Auth, OTP, Refresh, RBAC & Avatar
│   │   └── health.test.js      # Integration tests Health & 404
│   └── unit/
│       ├── apiResponse.test.js
│       ├── appError.test.js
│       ├── auth.service.test.js
│       ├── otpEmail.template.test.js
│       ├── user.service.test.js
│       └── validate.test.js
├── src/
│   ├── assets/                 # Aset statis (logo-white.png resmi Bilik Kucing)
│   ├── config/                 # Konfigurasi aplikasi & koneksi eksternal
│   │   ├── cloudinary.js       # Helper upload & delete gambar Cloudinary
│   │   ├── database.js         # Inisialisasi Knex instance & health check
│   │   ├── env.js              # Manajemen & validasi environment variables
│   │   └── redis.js            # Inisialisasi Redis client (ioredis) & health check
│   ├── constants/              # HTTP Status & konstanta global
│   │   └── httpStatus.js
│   ├── controllers/            # Layer handler HTTP request & response
│   │   ├── auth.controller.js  # Controller autentikasi (register, login, OTP, refresh, dll)
│   │   ├── health.controller.js
│   │   └── user.controller.js  # Controller profil (/me, /me/avatar) & manajemen user
│   ├── middlewares/            # Middleware kustom Express
│   │   ├── auth.middleware.js         # JWT Authentication & RBAC Authorization
│   │   ├── errorHandler.middleware.js # Centralized error & malformed JSON handler
│   │   ├── notFound.middleware.js     # 404 Not Found handler
│   │   ├── rateLimiter.middleware.js  # Rate Limiter berbasis Redis (configurable via .env)
│   │   ├── upload.middleware.js       # Reusable image upload middleware (Multer)
│   │   └── validate.middleware.js     # Request validator via Zod
│   ├── repositories/           # Data Access Layer (interaksi DB via Knex)
│   │   └── user.repository.js
│   ├── routes/                 # Definisi routing endpoint API
│   │   ├── auth.route.js       # Route autentikasi (/api/v1/auth)
│   │   ├── health.route.js     # Route health check (/api/v1/health)
│   │   ├── index.js            # Router aggregator (/api/v1)
│   │   └── user.route.js       # Route profil & user (/api/v1/users)
│   ├── services/               # Business Logic Layer & Redis Caching
│   │   ├── auth.service.js     # Logika autentikasi, OTP Redis, Google OAuth & rotasi token
│   │   └── user.service.js     # Logika profil, upload avatar & Redis Cache-Aside
│   ├── templates/              # Template Email Transaksional (Design Guide Bilik Kucing)
│   │   ├── otp-email.html      # Raw HTML template email OTP (bisa dibuka di Live Server)
│   │   └── otpEmail.template.js # Renderer HTML (escaped) & plain-text MIME fallback
│   ├── utils/                  # Utility & helper functions
│   │   ├── apiResponse.js      # Standardized JSON response envelope
│   │   ├── appError.js         # Custom operational AppError class
│   │   ├── cookie.js           # Helper HttpOnly cookie untuk refresh_token
│   │   ├── logger.js           # Structured logger via Winston
│   │   └── mailer.js           # Pengirim email SMTP via Nodemailer (+ dev fallback log)
│   ├── validations/            # Skema validasi request (Zod)
│   │   ├── auth.validation.js
│   │   └── user.validation.js
│   ├── app.js                  # Setup Express, Helmet, CORS, Cookie Parser, Morgan
│   └── server.js               # Entry point, koneksi DB/Redis & graceful shutdown
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile                  # Multi-stage Docker build (development & production)
├── docker-compose.yml          # Container App, PostgreSQL 16, dan Redis 7
├── knexfile.js                 # Konfigurasi Knex (development, test, production)
├── package.json
├── PRODUCT.md                  # Dokumen konteks produk (Impeccable)
├── vitest.config.js            # Konfigurasi Vitest
└── README.md
```

---

## ⚙️ Konfigurasi Environment (`.env`)

Salin `.env.example` menjadi `.env` dan sesuaikan nilainya:

```env
# Server Configuration
NODE_ENV=development
PORT=5000

# PostgreSQL Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=capstone_db

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# CORS
CORS_ORIGIN=*

# JWT Authentication
JWT_SECRET=supersecretjwtsecretkeyreplaceinproduction123!
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=supersecretrefreshsecretkeyreplaceinproduction456!
JWT_REFRESH_EXPIRES_IN=7d

# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback

# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Email / SMTP Configuration (Nodemailer)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-gmail-app-password
SMTP_FROM="Bilik Kucing - Cat Cafe & Eatery" <no-reply@bilikkucing.com>

# Rate Limiter Configuration (window in minutes)
RATE_LIMIT_GLOBAL_WINDOW_MINUTES=15
RATE_LIMIT_GLOBAL_MAX=100
RATE_LIMIT_AUTH_WINDOW_MINUTES=15
RATE_LIMIT_AUTH_MAX=10
```

> **Catatan Mode Dev (SMTP)**: Jika `SMTP_USER` dan `SMTP_PASS` dikosongkan saat development lokal, pengiriman email tidak akan error melainkan otomatis mencetak kode OTP 6 digit di terminal server (`[DEV MAILER] ... >>> 123456 <<<`).

---

## 🛠️ Cara Menjalankan Aplikasi

### Opsi 1: Menggunakan Docker Compose (Direkomendasikan)

Semua service (API, PostgreSQL, Redis) dijalankan di dalam container:

1. **Salin file konfigurasi environment:**
   ```bash
   cp .env.example .env
   ```
2. **Jalankan seluruh container:**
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

### Opsi 2: Menjalankan Database & Redis di Docker, API di Host Lokal

1. **Jalankan hanya PostgreSQL & Redis via Docker:**
   ```bash
   docker compose up -d postgres redis
   ```
2. **Install dependencies & siapkan `.env`:**
   ```bash
   npm install
   cp .env.example .env
   ```
   *(Pastikan `DB_HOST=localhost` dan `REDIS_HOST=localhost` di `.env`)*
3. **Jalankan migrasi & seeder:**
   ```bash
   npm run migrate:latest
   npm run seed:run
   ```
4. **Jalankan server development:**
   ```bash
   npm run dev
   ```

Server berjalan di `http://localhost:5000`.

---

### 👤 Akun Bawaan Seeder (`01_seed_users.js`)

Setelah menjalankan `npm run seed:run`, akun berikut langsung tersedia untuk testing (semua menggunakan password **`password123`**):

| Role | Email | Password | Status Verifikasi |
| :--- | :--- | :--- | :--- |
| **`admin`** | `admin@catcafe.com` | `password123` | `is_email_verified: true` (Siap login) |
| **`user`** | `john.doe@example.com` | `password123` | `is_email_verified: true` (Siap login) |
| **`user`** | `jane@example.com` | `password123` | `is_email_verified: false` (Untuk tes blokir login belum verifikasi) |

---

## 📜 Skrip NPM yang Tersedia

| Command | Keterangan |
| :--- | :--- |
| `npm start` | Menjalankan server dalam mode produksi |
| `npm run dev` | Menjalankan server dalam mode development dengan nodemon |
| `npm test` | Menjalankan seluruh suite unit & integration test via Vitest |
| `npm run test:watch` | Menjalankan testing dalam mode interaktif watch |
| `npm run migrate:make <nama>` | Membuat file migration baru di `database/migrations/` |
| `npm run migrate:latest` | Menjalankan seluruh migration database terbaru |
| `npm run migrate:rollback` | Rollback batch migration terakhir |
| `npm run seed:make <nama>` | Membuat file seeder baru di `database/seeds/` |
| `npm run seed:run` | Mengisi data awal ke database |

---

## 📡 API Endpoints

Semua endpoint diawali dengan prefix `/api/v1` dan dilindungi oleh `globalLimiter` (configurable via `.env`).

### 1. Health Check
- **`GET /api/v1/health`** — Mengecek status server, koneksi PostgreSQL, dan koneksi Redis.

### 2. Authentication (`/api/v1/auth`)
- **`POST /api/v1/auth/register`** *(Protected by `authLimiter`)*
  - Mendaftarkan user baru (`role` default: `'user'`, `is_email_verified: false`), mengirim OTP 6 digit ke email, dan mengaktifkan cooldown resend 60 detik. **Tidak mengeluarkan token sampai email diverifikasi.**
  - Body:
    ```json
    {
      "full_name": "Nadia Adopter",
      "email": "nadia@example.com",
      "password": "password123",
      "whatsapp_number": "081234567890",
      "city_or_address": "Jakarta"
    }
    ```
- **`POST /api/v1/auth/verify-email`** *(Protected by `authLimiter`)*
  - Memverifikasi email user menggunakan OTP 6 digit (`{ "email", "otp" }`).
- **`POST /api/v1/auth/resend-verification`** *(Protected by `authLimiter` + Cooldown 60 detik/email)*
  - Mengirim ulang OTP 6 digit verifikasi email (`{ "email" }`).
- **`POST /api/v1/auth/login`** *(Protected by `authLimiter`)*
  - Login dengan `{ "email", "password" }`. Wajib `is_email_verified: true` (jika belum verified akan ditolak `403 Forbidden`).
  - Mengembalikan Access Token (`15m`) di JSON `data.token` dan mengeset Refresh Token (`7d`) di `HttpOnly` cookie `refresh_token`.
- **`POST /api/v1/auth/google`** *(Protected by `authLimiter`)*
  - Login / Register instan dengan Google OAuth (`{ "id_token" }`). Otomatis `role: 'user'` dan `is_email_verified: true`.
- **`POST /api/v1/auth/refresh`** *(Cookie: `refresh_token`)*
  - Menukar `HttpOnly` cookie `refresh_token` dengan Access Token baru + merotasi Refresh Token di Redis (*Refresh Token Rotation & Reuse Detection*).
- **`POST /api/v1/auth/forgot-password`** *(Protected by `authLimiter` + Cooldown 60 detik/email)*
  - Mengirim OTP 6 digit reset kata sandi ke email yang sudah terverifikasi (`{ "email" }`).
- **`POST /api/v1/auth/reset-password`** *(Protected by `authLimiter`)*
  - Mereset kata sandi menggunakan OTP 6 digit (`{ "email", "otp", "new_password" }`) dan mencabut seluruh sesi refresh token aktif user tersebut.
- **`GET /api/v1/auth/me`** *(Header: `Authorization: Bearer <token>`)*
  - Mengecek sesi & profil user yang sedang login.
- **`PUT /api/v1/auth/change-password`** *(Header: `Authorization: Bearer <token>`)*
  - Mengubah kata sandi (`{ "old_password", "new_password" }`), wajib email terverifikasi, dan mencabut seluruh sesi refresh token aktif.
- **`POST /api/v1/auth/logout`** *(Header: `Authorization: Bearer <token>`)*
  - Memasukkan Access Token ke blacklist Redis, mencabut Refresh Token device tersebut di Redis, dan menghapus cookie `refresh_token`.

### 3. User Profile & Management (`/api/v1/users`) — Protected & RBAC
- **`GET /api/v1/users/me`** *(Authenticated)* — Mengambil profil diri sendiri.
- **`PUT /api/v1/users/me`** *(Authenticated)* — Memperbarui profil diri sendiri (`full_name`, `whatsapp_number`, `city_or_address`, `avatar_url`).
- **`PUT /api/v1/users/me/avatar`** *(Authenticated, Body: `form-data` key `avatar`)* — Upload & update foto avatar ke Cloudinary (maks 2MB, JPEG/PNG/WebP/GIF).
- **`GET /api/v1/users?page=1&limit=10`** *(Admin only)* — Mengambil daftar seluruh user (paginated).
- **`GET /api/v1/users/:id`** *(Authenticated)* — Mengambil detail user berdasarkan UUID (menggunakan *Redis Cache-Aside*).
- **`POST /api/v1/users`** *(Admin only)* — Membuat user baru langsung oleh admin (otomatis `is_email_verified: true`).
- **`PUT /api/v1/users/:id`** *(Authenticated)* — Mengupdate data user berdasarkan UUID & invalidasi cache Redis.
- **`DELETE /api/v1/users/:id`** *(Admin only)* — Menghapus user berdasarkan UUID & invalidasi cache Redis.

### 4. Partner Shelters (`/api/v1/shelters`) — Public Read & Admin CRUD
- **`GET /api/v1/shelters?page=1&limit=10&is_active=true&search=bandung`** *(Public)*
  - Mengambil daftar shelter partner berhalaman (mendukung filter `is_active` dan pencarian nama `search`).
- **`GET /api/v1/shelters/:id`** *(Public)*
  - Mengambil detail shelter berdasarkan UUID (menggunakan *Redis Cache-Aside*).
- **`POST /api/v1/shelters`** *(Admin only — mendukung JSON atau `multipart/form-data` dengan file `photo`)*
  - Menambahkan shelter partner baru (`name`, `story`, `contact_info`, `is_active`, opsional `photo` / `photo_url`).
- **`PUT /api/v1/shelters/:id`** *(Admin only — mendukung JSON atau `multipart/form-data` dengan file `photo`)*
  - Memperbarui data shelter, menghapus foto lama di Cloudinary jika diganti, dan menginvalidasi cache Redis.
- **`PUT /api/v1/shelters/:id/photo`** *(Admin only — `form-data` key `photo`)*
  - Upload/ganti foto shelter ke Cloudinary (maks 3MB, JPEG/PNG/WebP/GIF).
- **`DELETE /api/v1/shelters/:id`** *(Admin only)*
  - Menghapus shelter, membersihkan foto di Cloudinary, dan menginvalidasi cache Redis.

---

## 📦 Standar Response API

Seluruh endpoint mengembalikan format JSON seragam:

### Sukses:
```json
{
  "success": true,
  "message": "User profile retrieved successfully",
  "data": {
    "id": "c76a911a-e8d1-4235-90d2-bfbd718d7f35",
    "full_name": "John Doe",
    "email": "john.doe@example.com",
    "role": "user",
    "whatsapp_number": "081298765432",
    "city_or_address": "Bandung",
    "avatar_url": "https://res.cloudinary.com/...",
    "is_email_verified": true,
    "is_simulated": false,
    "created_at": "2026-11-19T08:35:00.000Z",
    "updated_at": "2026-11-19T08:35:00.000Z"
  }
}
```

### Error / Validasi Gagal / Cooldown:
```json
{
  "success": false,
  "message": "Please wait 42 seconds before requesting a new OTP.",
  "errors": {
    "retry_after_seconds": 42
  }
}
```

---

## 🧪 Panduan Setup & Testing di Postman

Agar seluruh anggota tim bisa melakukan testing API dengan cepat tanpa copy-paste token manual, ikuti konfigurasi Postman berikut:

### 1. Buat Environment di Postman
Buka tab **Environments** di Postman, buat environment baru (misal: `variables`), lalu tambahkan variabel berikut dan aktifkan di dropdown pojok kanan atas:

| Variable | Type | Initial / Current Value | Keterangan |
| :--- | :--- | :--- | :--- |
| `LOCAL_BILIK` | `default` | `http://localhost:5000/` | Base URL server lokal |
| `CUKING_TOKEN` | `secret` | *(kosongkan)* | Otomatis terisi Access Token saat login sebagai `user` |
| `CUKING_ADMIN` | `secret` | *(kosongkan)* | Otomatis terisi Access Token saat login sebagai `admin` |
| `REFRESH_TOKEN` | `secret` | *(kosongkan)* | Otomatis terisi dari `HttpOnly` cookie `refresh_token` |

---

### 2. Pasang Script Otomatis Simpan Token (`Post-response`)
Pada request **`POST {{LOCAL_BILIK}}api/v1/auth/login`**, **`POST {{LOCAL_BILIK}}api/v1/auth/google`**, dan **`POST {{LOCAL_BILIK}}api/v1/auth/refresh`**, buka tab **Scripts ➔ Post-response** lalu tempel script berikut:

```javascript
if (pm.response.code === 200 || pm.response.code === 201) {
    const res = pm.response.json();
    const token = res?.data?.token;
    const role = res?.data?.user?.role;

    if (token) {
        if (role === "admin") {
            pm.environment.set("CUKING_ADMIN", token);
            console.log("Token disimpan ke CUKING_ADMIN");
        } else if (role === "user") {
            pm.environment.set("CUKING_TOKEN", token);
            console.log("Token disimpan ke CUKING_TOKEN");
        }
    }

    const refreshToken = pm.cookies.get("refresh_token");
    if (refreshToken) {
        pm.environment.set("REFRESH_TOKEN", refreshToken);
        console.log("Refresh token disimpan ke REFRESH_TOKEN");
    }
}
```

---

### 3. Cara Memakai Token di Request Terproteksi
Untuk semua endpoint yang membutuhkan autentikasi:
1. Buka tab **Authorization** pada request tersebut.
2. Pilih **Auth Type**: `Bearer Token`.
3. Isi kolom **Token**:
   - Gunakan `{{CUKING_TOKEN}}` untuk menguji sebagai **User / Adopter biasa**.
   - Gunakan `{{CUKING_ADMIN}}` untuk menguji sebagai **Admin** (misalnya `GET /api/v1/users` atau `DELETE /api/v1/users/:id`).

---

### 4. Urutan Testing Alur Autentikasi (End-to-End)

1. **Register User Baru (`POST {{LOCAL_BILIK}}api/v1/auth/register`)**
   - Mengembalikan `201 Created` dengan `requires_verification: true` *(belum mengeluarkan token karena wajib verifikasi email dulu)*.
   - **Ambil Kode OTP 6 Digit**:
     - Jika `SMTP_USER` & `SMTP_PASS` di `.env` sudah diisi, cek inbox email.
     - Jika SMTP belum diisi, lihat log terminal server: `[DEV MAILER] ... >>> 123456 <<<`.
2. **Verifikasi Email (`POST {{LOCAL_BILIK}}api/v1/auth/verify-email`)**
   - Kirim body JSON `{ "email": "...", "otp": "123456" }` ➔ status `is_email_verified` berubah menjadi `true`.
   - *(Jika ingin tes kirim ulang OTP via `POST /api/v1/auth/resend-verification`, terdapat jeda/cooldown **60 detik** per email di Redis).*
3. **Login (`POST {{LOCAL_BILIK}}api/v1/auth/login`)**
   - Kirim `{ "email": "...", "password": "..." }`.
   - Script Post-response otomatis menyimpan Access Token (`15m`) ke `{{CUKING_TOKEN}}` / `{{CUKING_ADMIN}}` dan Postman otomatis menyimpan `HttpOnly` cookie `refresh_token` (`7d`).
   - *(Akun Admin bawaan seeder: `admin@catcafe.com` / `password123` — sudah otomatis verified).*
4. **Refresh Token Rotation (`POST {{LOCAL_BILIK}}api/v1/auth/refresh`)**
   - Set **Authorization**: `No Auth` dan **Body**: `none` (Postman otomatis mengirim cookie `refresh_token`).
   - Klik **Send** ➔ mengeluarkan Access Token baru + merotasi cookie `refresh_token` di Redis.
5. **Upload Avatar (`PUT {{LOCAL_BILIK}}api/v1/users/me/avatar`)**
   - **Authorization**: `Bearer Token` ➔ `{{CUKING_TOKEN}}`.
   - **Body**: pilih **`form-data`** ➔ tambahkan key `avatar` (ubah tipe dari `Text` ke **`File`**) ➔ pilih gambar (`.jpg`/`.png`/`.webp`, maks 2MB).
6. **Logout (`POST {{LOCAL_BILIK}}api/v1/auth/logout`)**
   - **Authorization**: `Bearer Token` ➔ `{{CUKING_TOKEN}}`.
   - **Body**: pastikan terpilih **`none`** *(jangan tinggalkan karakter di raw JSON)*.
   - Memasukkan Access Token ke blacklist Redis dan mencabut Refresh Token aktif.

---

### 5. Cara Tes Google OAuth (`POST /api/v1/auth/google`) di Postman
Untuk mendapatkan `id_token` asli Google tanpa menunggu aplikasi Frontend:
1. Di **Google Cloud Console ➔ Credentials ➔ OAuth 2.0 Client ID**, pastikan bagian **Authorized redirect URIs** memiliki:
   ```text
   https://developers.google.com/oauthplayground
   ```
2. Buka [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/).
3. Klik ikon **Gear (⚙️)** di pojok kanan atas ➔ centang **Use your own OAuth credentials** ➔ masukkan `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` dari `.env`.
4. Pada **Step 1**, masukkan scope `openid email profile` ➔ klik **Authorize APIs** dan login dengan akun Gmail Anda.
5. Pada **Step 2**, klik **Exchange authorization code for tokens** ➔ salin nilai **`id_token`**.
6. Di Postman, kirim `POST {{LOCAL_BILIK}}api/v1/auth/google` dengan Body **raw (JSON)**:
   ```json
   {
     "id_token": "eyJhbGciOiJSUzI1NiIs..."
   }
   ```
