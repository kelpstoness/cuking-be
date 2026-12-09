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
- **Testing**: [Vitest](https://vitest.dev/) & [Supertest](https://github.com/ladjs/supertest) (**19 test suites / 145 tests**)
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
4. **Upload Gambar Single & Multiple (List `jsonb`) ke Cloudinary**:
   - Upload avatar (`PUT /api/v1/users/me/avatar`) memvalidasi tipe file (JPEG/PNG/WebP/GIF, maks 2MB), otomatis crop `500x500` WebP fokus wajah (`gravity: 'face'`), menghapus avatar lama di Cloudinary, dan menginvalidasi cache profil di Redis.
   - Modul CMS (`shelters`, `menus`, `promos`, `articles`, `site_settings`) mendukung **list foto (`jsonb` array)** dengan upload hingga **5 foto sekaligus** via `multipart/form-data` (`photos` / `images`), otomatis membersihkan gambar lama di Cloudinary saat diganti atau dihapus.
5. **Modul CMS Lengkap & Operasional Kafe**:
   - **CMS**: Partner Shelters (`/api/v1/shelters`), Katalog Menu Kafe (`/api/v1/menus`), Banner Promo (`/api/v1/promos` dengan filter `?active_now=true`), Artikel Edukasi (`/api/v1/articles` dengan auto-slug unik & lookup UUID/Slug), dan Pengaturan Situs Singleton (`/api/v1/site-settings` termasuk `google_maps_url`, `email_contact`, `hero_image_urls`, dan `chatbot_knowledge_base`).
   - **Reservasi Meja Kafe (`/api/v1/reservations`)**: Mendukung **Guest (tanpa login, `user_id = null`)** maupun **User Login** (`optionalAuthenticate`), auto-generate kode booking (`RSV-YYYY-XXXX`), tautan konfirmasi WhatsApp pre-filled (`whatsapp_confirmation_url`), cek status publik via kode, dan alokasi meja oleh Admin.
   - **Ulasan & Analisis Sentimen (`/api/v1/feedbacks`)**: Mendukung ulasan Guest maupun User Login, ringkasan rata-rata rating & distribusi sentimen (`/summary`), serta endpoint pembaruan hasil prediksi sentimen AI & status notifikasi WA (`PATCH /:id/sentiment`).
   - **Chatbot AI RAG & Knowledge Base (`/api/v1/rag`)**: Endpoint feed dokumen teragregasi (`GET /api/v1/rag/documents`) siap *chunking & embedding* untuk layanan AI Chatbot, manajemen knowledge tambahan oleh Admin (`chatbot_knowledge`, termasuk upload `.txt`/`.md`), serta event webhook otomatis (`knowledge.created`, `knowledge.updated`, `knowledge.deleted`) dengan `x-rag-webhook-secret: <RAG_WEBHOOK_SECRET>` & `Authorization: Bearer <CHATBOT_INBOUND_TOKEN>`.
6. **Template Email Transaksional Resmi Bilik Kucing**:
   - Mengikuti *Design Guideline Bilik Kucing (Digital - 2024)* lengkap dengan logo resmi inline (`cid:bilik-kucing-logo`), kompatibilitas Outlook Desktop (MSO), dark mode, ergonomi copy-paste OTP satu baris, `aria-label` per digit untuk screen reader, serta fallback `text/plain`.

---

## 📁 Struktur Folder (Industry Standard)

```text
BE/
├── database/                   # Migrasi & Seeder Database
│   ├── migrations/
│   │   ├── 20261109000000_create_users_table.js
│   │   ├── 20261119000001_add_is_email_verified_to_users.js
│   │   ├── 20261120000001_create_shelters_table.js
│   │   ├── 20261124000001_update_shelters_photo_urls.js
│   │   ├── 20261124000002_create_menus_table.js
│   │   ├── 20261124000003_create_promos_table.js
│   │   ├── 20261124000004_create_articles_table.js
│   │   ├── 20261124000005_create_site_settings_table.js
│   │   ├── 20261124000006_create_reservations_table.js
│   │   ├── 20261124000007_create_feedbacks_table.js
│   │   ├── 20261130000001_create_chatbot_knowledge_table.js
│   │   ├── 20261203000001_merge_faq_umum_category_in_chatbot_knowledge.js
│   │   ├── 20261208000001_create_cats_table.js
│   │   ├── 20261208000002_create_cat_photos_table.js
│   │   ├── 20261209000001_create_user_preferences_table.js
│   │   ├── 20261209000002_create_ai_recommendations_table.js
│   │   ├── 20261209000003_create_adoption_tickets_table.js
│   │   └── 20261209000004_create_ai_training_pairs_table.js
│   └── seeds/
│       ├── 01_seed_users.js                  # Data awal user & admin Bilik Kucing
│       ├── 02_seed_shelters.js               # Data awal mitra shelter
│       ├── 03_seed_cms.js                    # Data awal menus, promos, articles, site_settings
│       ├── 04_seed_reservations_feedbacks.js # Data awal reservasi meja & ulasan sentimen
│       ├── 05_seed_chatbot_knowledge.js      # Data awal knowledge base tambahan Chatbot AI
│       └── 06_seed_cats.js                   # Data awal katalog kucing & galeri cat_photos
├── postman/                    # Koleksi Postman Lokal (Git-synced YAML)
│   └── collections/Bilik Kucing/
│       ├── Auth/
│       ├── user/
│       ├── shelters/
│       ├── cats/
│       ├── adoptions/
│       ├── menus/
│       ├── promos/
│       ├── articles/
│       ├── site_settings/
│       ├── reservations/
│       ├── feedbacks/
│       ├── knowledges/
│       └── security/
├── tests/                      # Automated Testing Suite (Vitest + Supertest)
│   ├── integration/
│   │   ├── adoption.test.js            # Adoption Flow, AI Matchmaking & Red Flags
│   │   ├── auth.test.js                # Auth, OTP, Refresh, RBAC & Avatar
│   │   ├── cat.test.js                 # Cat Catalog & AI Prototype Feed
│   │   ├── cms.test.js                 # Menus, Promos, Articles & Site Settings
│   │   ├── health.test.js              # Health & 404
│   │   ├── rag.test.js                 # RAG Documents Feed & Chatbot Knowledge + Webhook
│   │   ├── reservationFeedback.test.js # Table Reservations & Customer Feedbacks
│   │   ├── security.test.js            # Security Logs & Attacker IP Tracking
│   │   └── shelter.test.js             # Partner Shelters
│   └── unit/
│       ├── adoptionMatcher.test.js
│       ├── apiResponse.test.js
│       ├── appError.test.js
│       ├── auth.service.test.js
│       ├── cat.service.test.js
│       ├── cms.service.test.js
│       ├── otpEmail.template.test.js
│       ├── shelter.service.test.js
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
│   │   ├── adoption.controller.js
│   │   ├── article.controller.js
│   │   ├── auth.controller.js
│   │   ├── cat.controller.js
│   │   ├── feedback.controller.js
│   │   ├── health.controller.js
│   │   ├── menu.controller.js
│   │   ├── promo.controller.js
│   │   ├── rag.controller.js
│   │   ├── reservation.controller.js
│   │   ├── security.controller.js
│   │   ├── shelter.controller.js
│   │   ├── siteSetting.controller.js
│   │   └── user.controller.js
│   ├── middlewares/            # Middleware kustom Express
│   │   ├── auth.middleware.js            # JWT Authentication, Optional Auth & RBAC
│   │   ├── errorHandler.middleware.js    # Centralized error & security event handler
│   │   ├── notFound.middleware.js        # 404 Not Found handler
│   │   ├── rateLimiter.middleware.js     # Rate Limiter berbasis Redis + logging 429
│   │   ├── securityMonitor.middleware.js # Passive probe detector (.env, XSS, SQLi)
│   │   ├── upload.middleware.js          # Single & Multiple image upload middleware (Multer)
│   │   └── validate.middleware.js        # Request validator via Zod
│   ├── repositories/           # Data Access Layer (interaksi DB via Knex)
│   │   ├── adoption.repository.js
│   │   ├── article.repository.js
│   │   ├── cat.repository.js
│   │   ├── feedback.repository.js
│   │   ├── menu.repository.js
│   │   ├── promo.repository.js
│   │   ├── rag.repository.js
│   │   ├── reservation.repository.js
│   │   ├── shelter.repository.js
│   │   ├── siteSetting.repository.js
│   │   └── user.repository.js
│   ├── routes/                 # Definisi routing endpoint API (/api/v1)
│   │   ├── adoption.route.js
│   │   ├── article.route.js
│   │   ├── auth.route.js
│   │   ├── cat.route.js
│   │   ├── feedback.route.js
│   │   ├── health.route.js
│   │   ├── index.js
│   │   ├── menu.route.js
│   │   ├── promo.route.js
│   │   ├── rag.route.js
│   │   ├── reservation.route.js
│   │   ├── security.route.js
│   │   ├── shelter.route.js
│   │   ├── siteSetting.route.js
│   │   └── user.route.js
│   ├── services/               # Business Logic Layer & Redis Caching
│   │   ├── adoption.service.js
│   │   ├── article.service.js
│   │   ├── auth.service.js
│   │   ├── cat.service.js
│   │   ├── feedback.service.js
│   │   ├── menu.service.js
│   │   ├── promo.service.js
│   │   ├── rag.service.js
│   │   ├── reservation.service.js
│   │   ├── shelter.service.js
│   │   ├── siteSetting.service.js
│   │   └── user.service.js
│   ├── templates/              # Template Email Transaksional (Design Guide Bilik Kucing)
│   │   ├── otp-email.html      # Raw HTML template email OTP (bisa dibuka di Live Server)
│   │   └── otpEmail.template.js # Renderer HTML (escaped) & plain-text MIME fallback
│   ├── utils/                  # Utility & helper functions
│   │   ├── adoptionMatcher.js    # Engine 15-bit Cosine + 8 Penalti & Evaluator Flag Adopsi
│   │   ├── apiResponse.js      # Standardized JSON response envelope
│   │   ├── appError.js         # Custom operational AppError class
│   │   ├── cookie.js           # Helper HttpOnly cookie untuk refresh_token
│   │   ├── logger.js           # Structured logger via Winston
│   │   ├── mailer.js           # Pengirim email SMTP via Nodemailer (+ dev fallback log)
│   │   ├── securityLogger.js   # Security event & IP strike tracker (`logs/security.log`)
│   │   └── spreadsheet.js      # Parser & generator Excel/CSV via SheetJS
│   ├── validations/            # Skema validasi request (Zod)
│   │   ├── adoption.validation.js
│   │   ├── article.validation.js
│   │   ├── auth.validation.js
│   │   ├── cat.validation.js
│   │   ├── feedback.validation.js
│   │   ├── menu.validation.js
│   │   ├── promo.validation.js
│   │   ├── rag.validation.js
│   │   ├── reservation.validation.js
│   │   ├── shelter.validation.js
│   │   ├── siteSetting.validation.js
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

# AI Chatbot RAG Sync Configuration
RAG_WEBHOOK_URL=
RAG_WEBHOOK_SECRET=
CHATBOT_INBOUND_TOKEN=

# AI Recommendation Model Sync Configuration (Prototype)
AI_CAT_WEBHOOK_URL=
AI_RECOMMENDATION_URL=
AI_WEBHOOK_SECRET=
AI_MODEL_INBOUND_TOKEN=

# AI Sentiment Analysis Configuration
SENTIMENT_BASE_URL=
SENTIMENT_API_KEY=
SENTIMENT_TIMEOUT_MS=10000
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
- **`POST /api/v1/shelters`** *(Admin only — `multipart/form-data` key `photos`/`photo` atau JSON)*
  - Menambahkan shelter partner baru beserta list foto `photo_urls` (`name`, `story`, `contact_info`, `is_active`).
- **`PUT /api/v1/shelters/:id`** *(Admin only — `multipart/form-data` atau JSON)*
  - Memperbarui data shelter, mengganti list foto Cloudinary jika ada file baru, dan menginvalidasi cache Redis.
- **`PUT /api/v1/shelters/:id/photo`** *(Admin only — `form-data` key `photos` / `photo`)*
  - Upload/ganti hingga 5 foto shelter ke Cloudinary (maks 3MB/file, otomatis hapus foto lama).
- **`DELETE /api/v1/shelters/:id`** *(Admin only)*
  - Menghapus shelter, membersihkan seluruh foto di Cloudinary, dan menginvalidasi cache Redis.
- **`GET /api/v1/shelters/import/template?format=xlsx`** *(Admin only — dukung `?format=xlsx` atau `?format=csv`)*
  - Download file template Excel/CSV siap isi untuk bulk import shelter.
- **`POST /api/v1/shelters/import`** *(Admin only — `form-data` key `file`, format `.xlsx`/`.xls`/`.csv`)*
  - Bulk import data shelter dari Excel/CSV (kolom: `name`, `story`, `contact_info`, `is_active`, `photo_urls`).

### 5. Cafe Menus (`/api/v1/menus`) — Public Read & Admin CRUD
- **`GET /api/v1/menus?page=1&limit=10&category=Minuman&is_available=true&search=`** *(Public)* — Daftar menu kafe & paket Catroom.
- **`GET /api/v1/menus/:id`** *(Public)* — Detail menu berdasarkan UUID (*Redis Cache-Aside*).
- **`POST /api/v1/menus`** *(Admin only — `form-data` dengan key `images` atau JSON)* — Tambah menu baru (`name`, `category`, `description`, `price`, `is_available`, `image_urls`).
- **`PUT /api/v1/menus/:id`** *(Admin only)* — Update detail menu.
- **`PUT /api/v1/menus/:id/images`** *(Admin only — `form-data` key `images`)* — Ganti list foto menu di Cloudinary.
- **`DELETE /api/v1/menus/:id`** *(Admin only)* — Hapus menu beserta seluruh fotonya di Cloudinary.
- **`GET /api/v1/menus/import/template?format=xlsx`** *(Admin only — dukung `?format=xlsx` atau `?format=csv`)* — Download file template Excel/CSV untuk bulk import menu.
- **`POST /api/v1/menus/import`** *(Admin only — `form-data` key `file`, format `.xlsx`/`.xls`/`.csv`)* — Bulk import daftar menu kafe dari Excel/CSV (kolom: `name`, `category`, `description`, `price`, `is_available`, `image_urls`).

### 6. Cafe Promos (`/api/v1/promos`) — Public Read & Admin CRUD
- **`GET /api/v1/promos?page=1&limit=10&is_active=true&active_now=true`** *(Public)* — Daftar promo (`active_now=true` memfilter promo yang berlaku hari ini).
- **`GET /api/v1/promos/:id`** *(Public)* — Detail promo (*Redis Cache-Aside*).
- **`POST /api/v1/promos`** *(Admin only — `form-data` key `images` atau JSON)* — Buat promo baru (`title`, `description`, `start_date`, `end_date >= start_date`, `is_active`, `image_urls`).
- **`PUT /api/v1/promos/:id`** *(Admin only)* — Update detail promo.
- **`PUT /api/v1/promos/:id/images`** *(Admin only — `form-data` key `images`)* — Ganti list poster/banner promo di Cloudinary.
- **`DELETE /api/v1/promos/:id`** *(Admin only)* — Hapus promo beserta gambarnya di Cloudinary.
- **`GET /api/v1/promos/import/template?format=xlsx`** *(Admin only — dukung `?format=xlsx` atau `?format=csv`)* — Download file template Excel/CSV untuk bulk import promo.
- **`POST /api/v1/promos/import`** *(Admin only — `form-data` key `file`, format `.xlsx`/`.xls`/`.csv`)* — Bulk import daftar promo dari Excel/CSV (kolom: `title`, `description`, `start_date`, `end_date`, `is_active`, `image_urls`).

### 7. Educational Articles (`/api/v1/articles`) — Public Read & Admin CRUD
- **`GET /api/v1/articles?page=1&limit=10&category=Edukasi&status=Published&search=`** *(Public)* — Daftar artikel edukasi kucing.
- **`GET /api/v1/articles/:idOrSlug`** *(Public)* — Ambil detail artikel berdasarkan **UUID** maupun **SEO Slug** (*Redis Cache-Aside*).
- **`POST /api/v1/articles`** *(Admin only — `form-data` key `images` atau JSON)* — Buat artikel baru (auto-generate `slug` unik & otomatis mengisi `published_at` saat `status = Published`).
- **`PUT /api/v1/articles/:id`** *(Admin only)* — Update artikel.
- **`PUT /api/v1/articles/:id/images`** *(Admin only — `form-data` key `images`)* — Ganti list foto artikel di Cloudinary.
- **`DELETE /api/v1/articles/:id`** *(Admin only)* — Hapus artikel beserta fotonya di Cloudinary.

### 8. Site Settings (`/api/v1/site-settings`) — Singleton Config
- **`GET /api/v1/site-settings`** *(Public)* — Mengambil pengaturan website (`cafe_name`, `tagline`, `hero_image_urls`, `address`, `google_maps_url`, `opening_hours`, `whatsapp_number`, `email_contact`, `instagram_handle`, `chatbot_knowledge_base`, SEO default).
- **`PUT /api/v1/site-settings`** *(Admin only — `form-data` key `images` atau JSON)* — Memperbarui pengaturan website & knowledge base chatbot.
- **`PUT /api/v1/site-settings/hero-images`** *(Admin only — `form-data` key `images`)* — Ganti list foto slider Hero Section di Cloudinary.

### 9. Cafe Table Reservations (`/api/v1/reservations`) — Guest, User & Admin
- **`POST /api/v1/reservations`** *(Public / Optional Auth)* — Buat reservasi meja kafe (mendukung **Guest `user_id = null`** maupun **User Login**). Mengembalikan `reservation_code` (`RSV-YYYY-XXXX`) dan `whatsapp_confirmation_url` otomatis ke WA kafe.
- **`GET /api/v1/reservations/code/:code`** *(Public)* — Cek status reservasi meja berdasarkan kode booking.
- **`GET /api/v1/reservations/me`** *(Authenticated User)* — Riwayat reservasi meja milik user yang sedang login.
- **`GET /api/v1/reservations?status=&reservation_date=&search=`** *(Admin only)* — Daftar seluruh reservasi meja.
- **`GET /api/v1/reservations/:id`** *(Admin only)* — Detail reservasi berdasarkan UUID.
- **`PUT /api/v1/reservations/:id`** *(Admin only)* — Konfirmasi status (`Menunggu Konfirmasi`, `Dikonfirmasi`, `Selesai`, `Dibatalkan`, `Tidak Hadir`), alokasi `table_number`, dan `admin_notes`.
- **`DELETE /api/v1/reservations/:id`** *(Admin only)* — Hapus reservasi.

### 10. Customer Feedbacks & Sentiment (`/api/v1/feedbacks`) — Guest, User & Admin
- **`GET /api/v1/feedbacks?rating=&sentiment_label=&search=`** *(Public)* — Daftar ulasan pelanggan (mendukung filter sentimen `Positif`/`Netral`/`Negatif`).
- **`GET /api/v1/feedbacks/summary`** *(Public)* — Ringkasan `total_reviews`, `average_rating`, `positive_count`, `neutral_count`, dan `negative_count`.
- **`GET /api/v1/feedbacks/:id`** *(Public)* — Detail ulasan berdasarkan UUID.
- **`POST /api/v1/feedbacks`** *(Public / Optional Auth)* — Kirim ulasan baru (`customer_name`, `rating` 1–5, `comment`) dari Guest maupun User Login; otomatis memanggil Sentiment AI (`POST ${SENTIMENT_BASE_URL}/predict`, header `X-Sentiment-Key`) untuk mengisi `sentiment_label` & `sentiment_confidence` dengan *fallback* rating bila layanan AI tidak aktif/timeout.
- **`PATCH /api/v1/feedbacks/:id/sentiment`** *(Admin only)* — Update manual `sentiment_label`, `sentiment_confidence`, dan `is_wa_notified`.
- **`POST /api/v1/feedbacks/:id/analyze`** *(Admin only)* — Analisis ulang sentimen komentar ulasan yang sudah ada via Sentiment AI.
- **`DELETE /api/v1/feedbacks/:id`** *(Admin only)* — Hapus ulasan.

### 11. Chatbot AI RAG & Knowledge Base (`/api/v1/rag`)
- **`GET /api/v1/rag/documents?sources=&updated_after=`** *(AI Service — Header `x-rag-webhook-secret: <RAG_WEBHOOK_SECRET>`)* — Feed dokumen teks bersih siap *chunking & embedding* dari `site_settings`, `chatbot_knowledge`, `menus`, `promos`, `shelters`, dan `articles`.
- **`GET /api/v1/rag/knowledge/:id`** *(AI Service — Header `x-rag-webhook-secret: <RAG_WEBHOOK_SECRET>`)* — Detail satu dokumen `chatbot_knowledge` berdasarkan UUID (*Redis Cache-Aside*).
- **`GET /api/v1/rag/knowledge?page=1&limit=10&category=&is_active=&search=`** *(Admin only)* — Daftar knowledge base tambahan milik Admin.
- **`POST /api/v1/rag/knowledge`** *(Admin only — JSON atau `form-data` upload `.txt`/`.md` key `file`)* — Tambah knowledge baru & kirim webhook `knowledge.created` ke `RAG_WEBHOOK_URL` (`x-rag-webhook-secret: <RAG_WEBHOOK_SECRET>` & `Authorization: Bearer <CHATBOT_INBOUND_TOKEN>`).
- **`PUT /api/v1/rag/knowledge/:id`** *(Admin only)* — Update knowledge & kirim webhook `knowledge.updated`.
- **`DELETE /api/v1/rag/knowledge/:id`** *(Admin only)* — Hapus knowledge & kirim webhook `knowledge.deleted`.

### 12. Cat Catalog & AI Prototype Feed (`/api/v1/cats`) — Public Read, Admin CRUD & AI Sync
- **`GET /api/v1/cats?page=1&limit=12&status=&age_category=&gender=&is_in_cafe=&energy_level=&shelter_id=&include_deceased=&search=`** *(Public)* — Daftar katalog kucing (23 kolom sinkron Data Dictionary DS + galeri `cat_photos`).
- **`GET /api/v1/cats/:idOrCode`** *(Public)* — Detail kucing berdasarkan **UUID** maupun **`cat_code`** (`BK001`, dst.) dengan *Redis Cache-Aside*.
- **`POST /api/v1/cats`** *(Admin only — `form-data` key `photos`/`photo` atau JSON)* — Tambah kucing baru + upload 1–5 foto Cloudinary (`cat_code` & `age_category` auto-generate jika kosong) & memicu prototype webhook `cat.created`.
- **`PUT /api/v1/cats/:id`** *(Admin only — `form-data` atau JSON)* — Update profil kucing & kirim prototype webhook `cat.updated` / `cat.status_changed`.
- **`PATCH /api/v1/cats/:id/status`** *(Admin only)* — Update cepat `status` (`Tersedia`, `Dalam proses`, `Diadopsi`, `Tidak Tersedia`), `is_in_cafe`, dan `deceased_date`.
- **`PUT /api/v1/cats/:id/photos`** *(Admin only — `form-data` key `photos`/`photo`)* — Ganti galeri foto kucing di Cloudinary.
- **`DELETE /api/v1/cats/:id`** *(Admin only)* — Hapus kucing beserta `cat_photos`, bersihkan Cloudinary & Redis cache, dan kirim prototype webhook `cat.deleted`.
- **`GET /api/v1/cats/ai-feed?status=&updated_after=&include_deceased=`** & **`GET /api/v1/cats/ai-feed/:idOrCode`** *(Prototype Model Rekomendasi AI — Header `x-ai-webhook-secret: <AI_WEBHOOK_SECRET>`)* — Feed data bersih 23 kolom Data Dictionary untuk sinkronisasi model rekomendasi AI.

### 13. Adoption Flow & AI Matchmaking (`/api/v1/adoptions`) — Anti-Bypass via AI Recommendation
- **`POST /api/v1/adoptions/preferences`** *(Authenticated User — Step 1)* — Simpan 10 fitur preferensi gaya hidup (termasuk multi-label `care_location`), hitung vektor biner 15-bit + skor rekomendasi (panggil `AI_RECOMMENDATION_URL` atau fallback lokal rumus `Pencocokan`: Cosine 15-bit − 8 Penalti), dan simpan ranking ke `ai_recommendations`.
- **`GET /api/v1/adoptions/preferences/me`** *(Authenticated User)* — Ambil kuesioner preferensi aktif terakhir.
- **`GET /api/v1/adoptions/recommendations/me`** *(Authenticated User)* — Ambil hasil ranking rekomendasi AI terakhir beserta detail kucing.
- **`POST /api/v1/adoptions/tickets`** *(Authenticated User — Step 2)* — Ajukan tiket adopsi (**wajib menyertakan `recommendation_id`** milik sendiri dengan `match_score > 0`), isi 5 pertanyaan Hard Filter + jadwal wawancara, auto-evaluasi `has_red_flag` & `risk_level` (`Aman`, `Perlu Konfirmasi`, `Red Flag`), terbitkan `ADP-YYYY-XXXX`, dan buat link WhatsApp konfirmasi.
- **`GET /api/v1/adoptions/tickets/me`** *(Authenticated User)* — Riwayat tiket adopsi milik user.
- **`PATCH /api/v1/adoptions/tickets/:id/cancel`** *(Authenticated User)* — Batalkan tiket sendiri (selama belum wawancara selesai; mengembalikan status kucing ke `Tersedia` jika perlu).
- **`GET /api/v1/adoptions/tickets?status=&risk_level=&has_red_flag=&cat_id=&search=`** *(Admin only — Step 3)* — Daftar seluruh tiket pengajuan adopsi beserta filter risiko.
- **`GET /api/v1/adoptions/tickets/:id`** *(Ticket Owner atau Admin)* — Detail tiket lengkap dengan profil kucing, preferensi Step 1, skor AI, dan daftar alasan flag.
- **`PATCH /api/v1/adoptions/tickets/:id`** *(Admin only — Step 3)* — Tetapkan jadwal wawancara fiks & perbarui status state-machine (`Jadwal Wawancara Disepakati` → `cats.status = Dalam proses`, `Disetujui (Diadopsi)` → `cats.status = Diadopsi` & `is_in_cafe = Tidak`, `Ditolak`/`Dibatalkan`/`Dikembalikan` → `Tersedia`), kirim prototype webhook `cat.status_changed`, dan catat outcome ke `ai_training_pairs`.
- **`GET /api/v1/adoptions/training-pairs?labeling_source=`** *(Admin atau `x-ai-webhook-secret`)* — Export pasangan data & label untuk retraining model ML tim Data Science.

### 14. Security Logs & Attacker IP Tracking (`/api/v1/security`) — Admin Only
- Secara otomatis mencatat event **`RATE_LIMIT_EXCEEDED`** (`429`), **`AUTH_FAILED`** (`401`), **`ACCESS_FORBIDDEN`** (`403`), **`REFRESH_TOKEN_REUSE`**, serta **`SUSPICIOUS_PROBE`** (scanning `/.env`, `/.git`, `/wp-admin`, `../`, pola SQLi/XSS) beserta IP penyerang, user-agent, dan penghitung strike 15 menit (`logs/security.log` + Redis `sec:strikes:<ip>`). Eskalasi alert otomatis terjadi saat IP mencapai `>= 10` strike.
- **`GET /api/v1/security/logs?limit=50&event=&ip=&level=`** *(Admin only)* — Lihat log event keamanan terbaru dengan filter IP, jenis event, dan level.
- **`GET /api/v1/security/summary`** *(Admin only)* — Ringkasan total event, jumlah alert brute-force, distribusi event, dan Top 10 IP terbanyak.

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
| `RAG_WEBHOOK_SECRET` | `secret` | *(samakan dengan `.env`)* | Secret untuk mengakses feed RAG Chatbot (`GET /api/v1/rag/documents`) |
| `AI_WEBHOOK_SECRET` | `secret` | *(samakan dengan `.env`)* | Secret untuk mengakses feed Model Rekomendasi AI (`GET /api/v1/cats/ai-feed`) |
| `ID_USER` / `ID_SHELTER` / `ID_CAT` / `CODE_CAT` / `ID_PREFERENCE` / `ID_RECOMMENDATION` / `ID_ADOPTION_TICKET` / `ID_MENU` / `ID_PROMO` / `ID_ARTICLE` / `SLUG_ARTICLE` / `ID_RESERVATION` / `CODE_RESERVATION` / `ID_FEEDBACK` / `ID_KNOWLEDGE` | `default` | *(kosongkan)* | Otomatis terisi dari Post-response script masing-masing folder |

> **Catatan Sinkronisasi Koleksi Postman**: Seluruh koleksi & definisi request sudah tersimpan di folder [`postman/collections/Bilik Kucing/`](postman/collections/Bilik%20Kucing/) (format YAML) dan seluruh request yang mendukung upload gambar sudah dikonfigurasi menggunakan `form-data`. Anggota tim cukup `git pull` lalu buka folder repository ini di Postman (*Open Local Folder / Connect Git Repository*).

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
