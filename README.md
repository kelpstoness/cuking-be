# Bilik Kucing — Cat Cafe & Eatery (Backend REST API)

Backend REST API untuk platform digital dan manajemen operasional **Bilik Kucing — Cat Cafe & Eatery** (*Capstone Project*). Dibangun di atas **Node.js (ESM)**, **Express.js**, **PostgreSQL 16 (Knex.js)**, dan **Redis 7**, serta terintegrasi dengan layanan **Cloudinary** (penyimpanan media), **Nodemailer** (OTP transaksional), dan **3 layanan AI eksternal** (*Cat Adoption Matchmaking*, *Sentiment Analysis*, dan *RAG Chatbot Knowledge Sync*).

---

## Repository Terkait

| Repository | Deskripsi | Tautan |
| :--- | :--- | :--- |
| **cuking-fe** | Frontend Web & Admin Dashboard | https://github.com/kelpstoness/cuking-fe |
| **cuking-wa** | Layanan Webhook & Notifikasi WhatsApp | https://github.com/kelpstoness/cuking-wa |
| **cuking-ai** | Layanan AI (Rekomendasi Adopsi, Sentimen, & Chatbot RAG) | https://github.com/kelpstoness/cuking-ai |
| **cuking-ds** | Data Science, Dataset, & Pemodelan ML | https://github.com/kelpstoness/cuking-ds |

---

## Daftar Isi

1. [Arsitektur Sistem & Tech Stack](#1-arsitektur-sistem--tech-stack)
2. [Fitur Utama & Aturan Bisnis](#2-fitur-utama--aturan-bisnis)
3. [Skema Database](#3-skema-database)
4. [Struktur Proyek](#4-struktur-proyek)
5. [Instalasi & Konfigurasi Environment](#5-instalasi--konfigurasi-environment)
6. [Menjalankan Aplikasi](#6-menjalankan-aplikasi)
7. [Konvensi API & Keamanan](#7-konvensi-api--keamanan)
8. [Referensi Lengkap Endpoint API](#8-referensi-lengkap-endpoint-api)
   - [8.1 Health Check (`/api/v1/health`)](#81-health-check-apiv1health)
   - [8.2 Authentication (`/api/v1/auth`)](#82-authentication-apiv1auth)
   - [8.3 Users & Profile (`/api/v1/users`)](#83-users--profile-apiv1users)
   - [8.4 Admin Dashboard (`/api/v1/dashboard`)](#84-admin-dashboard-apiv1dashboard)
   - [8.5 Partner Shelters (`/api/v1/shelters`)](#85-partner-shelters-apiv1shelters)
   - [8.6 Cat Catalog & AI Sync (`/api/v1/cats`)](#86-cat-catalog--ai-sync-apiv1cats)
   - [8.7 Adoption Flow & AI Matchmaking (`/api/v1/adoptions`)](#87-adoption-flow--ai-matchmaking-apiv1adoptions)
   - [8.8 Cafe Menus (`/api/v1/menus`)](#88-cafe-menus-apiv1menus)
   - [8.9 Cafe Promos (`/api/v1/promos`)](#89-cafe-promos-apiv1promos)
   - [8.10 Educational Articles (`/api/v1/articles`)](#810-educational-articles-apiv1articles)
   - [8.11 Site Settings (`/api/v1/site-settings`)](#811-site-settings-apiv1site-settings)
   - [8.12 Cafe Table Reservations (`/api/v1/reservations`)](#812-cafe-table-reservations-apiv1reservations)
   - [8.13 Customer Feedbacks & Sentiment AI (`/api/v1/feedbacks`)](#813-customer-feedbacks--sentiment-ai-apiv1feedbacks)
   - [8.14 Chatbot AI RAG & Knowledge (`/api/v1/rag`)](#814-chatbot-ai-rag--knowledge-apiv1rag)
   - [8.15 Security Logs & IP Tracking (`/api/v1/security`)](#815-security-logs--ip-tracking-apiv1security)
   - [8.16 Frequently Asked Questions (`/api/v1/faqs`)](#816-frequently-asked-questions-apiv1faqs)
   - [8.17 WhatsApp Admin Control (`/api/v1/whatsapp`)](#817-whatsapp-admin-control-apiv1whatsapp)
9. [Kontrak Integrasi Layanan AI & Webhook](#9-kontrak-integrasi-layanan-ai--webhook)
10. [Pengujian & Panduan Postman](#10-pengujian--panduan-postman)

---

## 1. Arsitektur Sistem & Tech Stack

Backend menerapkan pola **Layered Architecture** (`Routes -> Middlewares -> Controllers -> Services -> Repositories`) sehingga validasi skema, logika bisnis, integrasi eksternal, dan query SQL terisolasi rapi dan mudah diuji.

```mermaid
flowchart LR
    FE["Frontend Web & Admin Dashboard"] -->|HTTPS / REST JSON| API["Express.js API (/api/v1)"]
    API --> MW["Middlewares (Helmet, CORS, Rate Limiter, Zod, Auth, Upload)"]
    MW --> SVC["Services & Business Rules"]
    SVC --> DB["PostgreSQL 16 (Knex.js)"]
    SVC --> REDIS["Redis 7 (Cache-Aside, OTP, Refresh JTI, Strikes)"]
    SVC --> CLD["Cloudinary (Media Storage)"]
    SVC --> SMTP["Nodemailer SMTP (OTP & Reservasi Email)"]
    SVC --> AIREC["AI Recommendation Service (HF Space)"]
    SVC --> AISENT["AI Sentiment Service (HF Space)"]
    SVC --> AIRAG["AI Chatbot RAG Service"]
```

### Tech Stack

| Komponen | Teknologi | Kegunaan |
| :--- | :--- | :--- |
| **Runtime & Bahasa** | Node.js (v20+ / v24, ES Modules) | Runtime JavaScript sisi server (`import/export`) |
| **Web Framework** | Express.js 4 | Routing, middleware pipeline, REST API |
| **Database RDBMS** | PostgreSQL 16 + Knex.js 3 | Penyimpanan relasional, transaksi, migrasi & seeder |
| **Cache & Session** | Redis 7 + `ioredis` | Cache-Aside profil/katalog, OTP TTL, token blacklist, JTI refresh token, strike IP |
| **Autentikasi** | `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `google-auth-library` | JWT `15m`, `HttpOnly` refresh cookie `7d` (rotation + reuse detection), Google OAuth 2.0 |
| **Validasi Request** | Zod | Validasi `body` & `params` dengan pesan error terstruktur |
| **Media & Spreadsheet** | Cloudinary, Multer, SheetJS (`xlsx`) | Upload single/multi-gambar (WebP), parse/export `.xlsx`/`.xls`/`.csv` |
| **Email & Queue** | Nodemailer, BullMQ | Email OTP (`otp-email.html`), email reservasi HTML + plain-text (`reservation-email.html`), & antrean async email/WA via BullMQ Redis |
| **Keamanan & Tracing** | Helmet, CORS, `express-rate-limit` (In-Memory), `sanitize-html`, Winston, Morgan | Proteksi header HTTP, multi-origin CORS (`exposedHeaders: ['X-Request-Id']`), sanitasi HTML artikel, `X-Request-Id` tracing, & audit log (`logs/security.log`) |
| **Testing** | Vitest + Supertest | **29 test suites / 257 unit & integration tests** |
| **Containerization** | Docker & Docker Compose | Orchestration container App, PostgreSQL 16, dan Redis 7 |

---

## 2. Fitur Utama & Aturan Bisnis

1. **Autentikasi Ketat, OTP (Batas 5× Coba), & Refresh Token Rotation**
   - Registrasi manual membuat akun dengan `is_email_verified: false` dan mengirim OTP 6 digit (TTL 10 menit di Redis + cooldown 60 detik per email). Setiap kode OTP dibatasi maksimal **5× percobaan salah** (`otp:attempts:...`); salah ke-5 otomatis menghapus OTP sehingga user wajib minta kode baru. Login ditolak (`403`) sebelum verifikasi.
   - Login Google (`POST /auth/google`) memverifikasi `id_token` dengan guard `GOOGLE_CLIENT_ID` di production, menolak akun Google dengan `email_verified === false`, serta menolak akun email+password yang belum ditautkan (`409 EMAIL_HAS_PASSWORD`). Penautan Google dilakukan manual melalui `POST /auth/google/link` (mengizinkan Gmail berbeda email), dan akun Google-only dapat menambahkan password lokal via `POST /auth/set-password`.
   - Access Token (`15m`) dikirim di JSON `data.token`; Refresh Token (`7d`) disimpan di `HttpOnly` cookie (`path: '/api/v1/auth'`) dengan rotasi di Redis (`rt:<userId>:<jti>`). Jika token lama dipakai ulang (*Reuse Detection*), seluruh sesi user langsung dicabut.
   - Middleware `authenticate` memverifikasi user langsung ke PostgreSQL agar akun yang dihapus/di-reseed tidak memicu error relasi database, dan mengunci endpoint `/users/:id` hanya untuk `admin` (mencegah celah IDOR).
2. **Alur Adopsi Kucing 3 Tahap & Rekomendasi AI**
   - **Step 1 (`POST /adoptions/preferences`)**: Menyimpan 10 fitur gaya hidup calon adopter, meng-encode vektor biner 15-bit, memanggil layanan **Cat Recommendation AI** (format `AdopterProfile`) dengan fallback lokal engine `Pencocokan` (Cosine 15-bit dikurangi 8 aturan penalti). Mengembalikan `recommendation_source`, `recommendation_source_note`, dan `score_source` per kucing. Setelah menerima rekomendasi, pengguna dapat mengirim ulasan model melalui `POST /adoptions/reviews` (dianalisis sentimennya oleh layanan `MODEL_REVIEW_SENTIMENT_BASE_URL`).
   - **Step 2 (`POST /adoptions/tickets`)**: Calon adopter dapat mengajukan tiket baik dari **hasil rekomendasi (`recommendation_id`)** maupun **langsung memilih kucing berstatus `Tersedia` (`cat_id`)** (pilihan form dapat diambil dari `GET /adoptions/form-options`). Saat tiket dibuat:
     - Kode tiket 8-hex (`ADP-YYYY-XXXXXXXX`, loop retry hingga 5×) dibuat bersama validasi, **pembatasan maksimal 1 tiket aktif per akun (`409 ACTIVE_TICKET_LIMIT`)**, dan pengecekan transaksi atomik (`forUpdate()` pada kucing) sehingga mencegah *race condition* atau duplikasi pengajuan (`409 DUPLICATE_TICKET`).
     - Usulan tanggal & jam wawancara (`proposed_interview_date`, `proposed_interview_time` `HH:mm`) bersifat **opsional**; kucing tetap berstatus `Tersedia` hingga Admin menyepakati jadwal wawancara.
     - Sistem mengevaluasi **Flag Merah / Kuning / Aman** dari 12+ opsi pekerjaan, domisili, alasan adopsi, sterilisasi kucing lama, kesiapan finansial, dan tingkat kesiapan (`Sangat siap` / `Jangka dekat` / `Masih jauh` / `Tidak Siap`).
     - Mengembalikan tautan WhatsApp pre-filled (`whatsapp_confirmation_url`, memakai `adoption_whatsapp_number` / fallback `whatsapp_number`, atau `null` jika belum diisi) serta alert WA ke admin via antrean.
   - **Step 3 (`PATCH /adoptions/tickets/:id`)**: Admin memfilter & mengurutkan antrean (`sort_by=priority` berdasarkan `readiness_level`), mengelola jadwal wawancara fiks dan status state-machine (`Jadwal Wawancara Disepakati` mengunci `cats.status = Dalam proses`, `Disetujui (Diadopsi)` mengubah kucing menjadi `Diadopsi` & `is_in_cafe = Tidak`; pembatalan/penolakan/pengembalian otomatis mengembalikan kucing ke `Tersedia` bila tidak ada tiket aktif lain), mengirim webhook AI, dan mencatat outcome ke `ai_training_pairs`. Riwayat tiket tetap terjaga (`ON DELETE SET NULL`) bila user dihapus.
3. **Katalog, CMS, Dashboard KPI, & Operasional Kafe**
   - Katalog kucing sinkron 23 kolom Data Dictionary tim Data Science (tanpa `maks_ditinggal`, `weight_kg` opsional/nullable, dan menyertakan `shelter_name` di level atas respons) dengan filter usia, gender, energi, shelter, status kafe, sorting (`sort_by` = `cat_code` | `name` | `created_at`, `sort_order` = `asc` | `desc`), serta protected AI feed `/cats/ai-feed`.
   - Mitra shelter (`/api/v1/shelters`) mendukung informasi lokasi (`address`, `google_maps_url`) dan daftar rekening bank/e-wallet donasi (`donation_accounts`: `[{ bank_name, account_number, account_name }]`).
   - Menu kafe (`/api/v1/menus`) mendukung penanda `is_best_seller`, filter `?is_best_seller=true|false`, endpoint cepat `PATCH /api/v1/menus/:id/best-seller`, serta opsi varian harga `variants` (`[{ label, price }]`, mis. ukuran `R`/`L`; jika `price` dikosongkan otomatis memakai harga varian terendah). Setiap perubahan atau penghapusan menu otomatis menginvalidasi cache `site_settings` agar harga/status menu pada paket promo HTM tetap sinkron.
   - Pengaturan situs (`/api/v1/site-settings`) menyimpan informasi dinamis reservasi Cat Area: `cat_area_htm`, `cat_area_htm_promos` (paket promo HTM mendukung item tetap `items` dan grup pilihan `choice_groups` "pilih N dari daftar" lengkap dengan `variant_label`, kalkulasi otomatis `htm_total`, `items_total`, `normal_price`/`normal_price_min`/`normal_price_max`, `price`, dan `savings`/`savings_min`/`savings_max`), `cat_area_htm_note`, `cat_area_max_guests` (divalidasi pada reservasi `Catroom Area` dengan error `422 CAT_AREA_MAX_GUESTS_EXCEEDED`), serta `cat_area_rules` (`[{ title, description }]`, maks 30 poin peraturan Catroom).
   - Kontrol sesi WhatsApp admin (`/api/v1/whatsapp`) memungkinkan Admin mengecek status koneksi & QR code Base64 dari `cuking-wa`, mereset sesi QR, serta mengirim pesan tes langsung dari dashboard.
   - Artikel mendukung upload gambar konten inline (`POST /articles/content-images` mengembalikan `url`, `public_id`, `width`, `height`), sanitasi HTML otomatis (`sanitize-html`, mengizinkan atribut `class` saja dan `<img>` khusus `https://res.cloudinary.com/`), kolom SEO (`focus_keyword`, `tags`, `is_noindex`), penguncian `slug` setelah `Published`, serta penghapusan gambar inline Cloudinary saat artikel dihapus. Artikel `Draft` otomatis disembunyikan dari publik/user biasa (`GET /articles` hanya menampilkan `Published`; `GET /articles/:idOrSlug` mengembalikan `404` untuk non-admin).
   - Reservasi meja mendukung **Guest (`user_id: null`)** maupun **User Login** dengan kode 8-hex (`RSV-YYYY-XXXXXXXX`), pembatalan mandiri (`PATCH /reservations/:id/cancel`), validasi jam `HH:mm`, batas tamu dinamis `cat_area_max_guests` khusus `Catroom Area`, tautan konfirmasi WhatsApp kontekstual, **cek status publik tersaring tanpa PII (`GET /reservations/code/:code`, dibatasi 20 req/15m)**, dan **email notifikasi *visit pass*** otomatis saat `created`, `confirmed` (beserta alamat, Google Maps, & Google Calendar), dan `cancelled` (terpisah antara pembatalan Admin vs mandiri).
   - Ulasan kafe (`/api/v1/feedbacks`, `comment` bersifat opsional) maupun ulasan model rekomendasi (`/api/v1/adoptions/reviews`) otomatis memprediksi sentimen via **Sentiment AI** (`/predict`, memakai `SENTIMENT_BASE_URL` + `SENTIMENT_API_KEY_HEADER` default `X-API-Key` untuk ulasan kafe, dan `MODEL_REVIEW_SENTIMENT_BASE_URL` + `MODEL_REVIEW_SENTIMENT_API_KEY_HEADER` default `X-Sentiment-Key` untuk ulasan model rekomendasi) dengan fallback berbasis rating bila layanan AI tidak tersedia/kosong; endpoint publik `GET /feedbacks` & `GET /feedbacks/:id` menyembunyikan `user_id`.
   - `GET /api/v1/dashboard/summary` merangkum seluruh metrik KPI kucing, adopsi, reservasi, feedback, dan user dalam satu kali panggilan API.
4. **Rate Limiting Ramah Jaringan Bersama, Mapping Error DB, & Pelacakan Penyerang**
   - `globalLimiter`: user login diidentifikasi berdasarkan `user:<id>` dari JWT terverifikasi sehingga tidak saling berebut kuota pada Wi-Fi kafe yang sama; token tidak valid/guest dihitung per IP ternormalisasi (`ipKeyGenerator`).
   - `authLimiter`: menghitung hanya upaya gagal (`skipSuccessfulRequests: true`) per kombinasi `(IP + email)` ditambah plafon keamanan per-IP untuk menahan *password spraying*.
   - `otpEmailLimiter` & `reservationLookupLimiter`: mencegah *SMTP bombing* pada OTP email serta membatasi enumerasi kode reservasi (`20` req / 15 menit per IP).
   - `errorHandler` memetakan kode PostgreSQL ke respon HTTP ramah (`23503` → `409`, `23505` → `409`, `22P02` → `400`) tanpa membocorkan kode raw database, menyertakan field terstruktur `code` (`ErrorCode`) dan `request_id`, serta menyaring `401` tanpa header/cookie token (`skipSecurityLog`) agar `AUTH_FAILED` di `logs/security.log` tidak penuh catatan palsu. IP dengan `>= 10` pelanggaran dalam 15 menit dieskalasi menjadi alert `SUSPECTED_BRUTE_FORCE_OR_ABUSE`.
   - `requestIdMiddleware` menetapkan/meneruskan header `X-Request-Id` dan menghubungkannya lewat `AsyncLocalStorage` ke seluruh log Winston (`[req:<id>]`), Morgan (`req=<id>`), `logs/security.log`, dan payload JSON error.

---

## 3. Skema Database

Database PostgreSQL dikelola melalui **34 file migrasi** dan **7 seeder** di `database/`.

| Tabel | Peran & Keterangan Utama |
| :--- | :--- |
| `users` | Akun pelanggan (`user`) dan pengelola (`admin`), status verifikasi email, `google_id`/`google_email`, profil kontak auto-fill |
| `shelters` | Mitra shelter asal kucing beserta cerita kerja sama, `address`, `google_maps_url`, rekening donasi `donation_accounts` (`jsonb`), dan array `photo_urls` (`jsonb`) |
| `cats` | Katalog kucing 23 kolom Data Dictionary (`cat_code` `BK001`, status `Tersedia`/`Dalam proses`/`Diadopsi`/`Tidak Tersedia`, atribut perilaku & requirement adopsi) |
| `cat_photos` | Galeri multi-foto kucing (`ON DELETE CASCADE` terhadap `cats`) |
| `user_preferences` | Preferensi gaya hidup Step 1 (`adopter_code` `U001`, 10 fitur inti, `encoded_features` 15-bit) |
| `ai_recommendations` | Hasil peringkat rekomendasi AI (`rank_order`, `match_score`, `match_reasons` `jsonb`) |
| `adoption_tickets` | Tiket adopsi Step 2 (`ticket_code` `ADP-YYYY-XXXXXXXX`, `cat_id`, `user_id`/`preference_id`/`recommendation_id` `ON DELETE SET NULL`, 5 hard filter, risk flag, jadwal wawancara, status review) |
| `ai_training_pairs` | Snapshot fitur & label (`ai_service`, `cosine_penalty`, `adoption_outcome`, `admin_feedback`) untuk retraining ML |
| `recommendation_reviews` | Ulasan pengguna terhadap hasil rekomendasi AI (`preference_id`, `rating` 1–5, `sentiment_label`, `sentiment_confidence`, `sentiment_score`, `sentiment_score_0_100`, `needs_review`, `model_version`) |
| `reservations` | Reservasi meja kafe (`reservation_code` `RSV-YYYY-XXXXXXXX`, `user_id` nullable untuk Guest, slot `HH:mm`, alokasi `table_number`) |
| `menus` | Katalog makanan, minuman, snack, dan paket Catroom (`image_urls` `jsonb`, harga dasar IDR, `variants` `jsonb`, `is_best_seller`) |
| `promos` | Promo & banner kafe dengan rentang `start_date`–`end_date` |
| `feedbacks` | Ulasan pelanggan (`rating` 1–5) beserta `sentiment_label`, `sentiment_confidence`, dan `is_wa_notified` |
| `articles` | Artikel edukasi dengan `slug` unik (terkunci setelah publish), status `Draft`/`Published`, `focus_keyword`, `tags` (`jsonb`), `is_noindex`, dan metadata SEO |
| `site_settings` | Pengaturan situs singleton (nama kafe, `logo_url`, hero slider, alamat, Google Maps, jam buka, `whatsapp_number`, `adoption_whatsapp_number`, `cat_area_htm`, `cat_area_htm_promos` `jsonb`, `cat_area_htm_note`, `cat_area_max_guests`, `cat_area_rules` `jsonb`, knowledge dasar chatbot) |
| `chatbot_knowledge` | Dokumen pengetahuan tambahan untuk sinkronisasi RAG Chatbot AI (input teks atau `.txt`/`.md`) |
| `faqs` | Daftar FAQ Bilik Kucing (`question`, `answer`, enum `category` terkunci, `display_order`, `is_active`; otomatis ditarik ke RAG Chatbot) |

---

## 4. Struktur Proyek

```text
BE/
├── database/
│   ├── migrations/             # 34 file migrasi Knex (20261109.. hingga 20261225..)
│   └── seeds/                  # 01_seed_users .. 07_seed_faqs (UUID tetap untuk BK001-BK006)
├── postman/
│   ├── collections/Bilik Kucing/   # 16 folder request YAML (Git-synced)
│   └── exports/                    # Bilik_Kucing.postman_collection.json (v2.1 ready import)
├── src/
│   ├── assets/                 # Aset gambar statis (logo-white.png)
│   ├── config/                 # env.js, database.js, redis.js, cloudinary.js
│   ├── constants/              # httpStatus.js, errorCodes.js
│   ├── controllers/            # 18 HTTP controllers (termasuk whatsapp, dashboard, faq, modelReview)
│   ├── middlewares/            # auth, errorHandler, notFound, rateLimiter, requestId, securityMonitor, upload, validate
│   ├── queues/                 # notification.queue.js (BullMQ email & WhatsApp queue + direct fallback)
│   ├── repositories/           # 14 Knex repositories (termasuk dashboard, faq, & modelReview)
│   ├── routes/                 # 17 route modules + index.js
│   ├── services/               # 14 business logic & external AI integration services
│   ├── templates/              # otp-email.html, otpEmail.template.js, reservation-email.html, reservationEmail.template.js
│   ├── utils/                  # adoptionMatcher, aiHealth, apiResponse, appError, cookie, logger, mailer, securityLogger, spreadsheet, waWebhook
│   ├── validations/            # 15 Zod validation schemas
│   ├── app.js                  # Setup Express, requestId, security middleware, routes, error handler
│   └── server.js               # Bootstrap HTTP server & graceful shutdown
├── tests/
│   ├── integration/            # 12 integration test suites (Supertest)
│   └── unit/                   # 17 unit test suites (Vitest)
├── .env.example                # Template 50 variabel environment
├── Dockerfile                  # Multi-stage image build
├── docker-compose.yml          # Container app, postgres (16), redis (7)
├── knexfile.js                 # Konfigurasi koneksi DB per environment
└── package.json
```

---

## 5. Instalasi & Konfigurasi Environment

Salin template environment sebelum menjalankan aplikasi:

```bash
cp .env.example .env
```

Seluruh **50 variabel** pada `.env.example`:

| Grup | Variabel | Default / Contoh | Keterangan |
| :--- | :--- | :--- | :--- |
| **Server** | `NODE_ENV`, `PORT`, `CORS_ORIGIN`, `FRONTEND_URL` | `development`, `5000`, `*`, `https://bilikkucing.com` | Mode runtime, port HTTP, list origin CORS dipisah koma (mis. `https://bilikkucing.com,https://www.bilikkucing.com`), & URL FE untuk link email |
| **PostgreSQL** | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `localhost`, `5432`, `postgres`, `postgres`, `bilik_kucing` | Kredensial & nama database PostgreSQL |
| **Redis** | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `localhost`, `6379`, *(kosong)* | Koneksi Redis untuk cache, OTP, dan sesi token |
| **JWT** | `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN` | `...`, `15m`, `...`, `7d` | Secret penanda tangan Access Token & Refresh Token |
| **Google OAuth** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | `your-client-id...`, `...`, `http://localhost:5000/api/v1/auth/google/callback` | Kredensial verifikasi `id_token` Google Sign-In |
| **Cloudinary** | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | `your_cloud_name`, `...`, `...` | Kredensial penyimpanan gambar avatar, kucing, & CMS |
| **SMTP** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `smtp.gmail.com`, `587`, `your-email@gmail.com`, `...` | Pengirim email OTP *(kosongkan `SMTP_USER`/`SMTP_PASS` saat dev untuk log OTP ke terminal)* |
| **Rate Limit** | `RATE_LIMIT_GLOBAL_WINDOW_MINUTES`, `RATE_LIMIT_GLOBAL_MAX`, `RATE_LIMIT_AUTH_WINDOW_MINUTES`, `RATE_LIMIT_AUTH_MAX` | `15`, `300`, `15`, `10` | Batas permintaan global (300/15m) & autentikasi gagal (10/15m per IP+email) |
| **RAG Chatbot** | `RAG_WEBHOOK_URL`, `RAG_WEBHOOK_SECRET`, `CHATBOT_INBOUND_TOKEN` | *(kosong)* | Endpoint webhook knowledge RAG, secret `x-rag-webhook-secret`, & Bearer token chatbot |
| **AI Rekomendasi** | `AI_CAT_WEBHOOK_URL`, `AI_RECOMMENDATION_URL`, `AI_WEBHOOK_SECRET`, `AI_MODEL_INBOUND_TOKEN`, `AI_MODEL_TIMEOUT_MS` | *(kosong)*, `10000` | Endpoint `/events` & `/recommendations`, secret `/cats/ai-feed`, Bearer token, timeout ms |
| **AI Sentimen (Ulasan Kafe)** | `SENTIMENT_BASE_URL`, `SENTIMENT_API_KEY`, `SENTIMENT_API_KEY_HEADER`, `SENTIMENT_TIMEOUT_MS` | *(kosong)*, `X-API-Key`, `10000` | Base URL model sentimen ulasan kafe (`/predict`), API key & nama header (default `X-API-Key`), timeout ms |
| **AI Sentimen (Ulasan Model)** | `MODEL_REVIEW_SENTIMENT_BASE_URL`, `MODEL_REVIEW_SENTIMENT_API_KEY`, `MODEL_REVIEW_SENTIMENT_API_KEY_HEADER`, `MODEL_REVIEW_SENTIMENT_TIMEOUT_MS` | *(kosong)*, `X-Sentiment-Key`, `10000` | Base URL model sentimen ulasan rekomendasi AI (`/predict`), API key & nama header (default `X-Sentiment-Key`), timeout ms |
| **WhatsApp Webhook** | `WA_WEBHOOK_URL`, `WA_WEBHOOK_SECRET`, `WA_WEBHOOK_TIMEOUT_MS` | *(kosong)*, `8000` | URL service `WA-Service`, shared secret `x-wa-webhook-secret`, & timeout ms |

---

## 6. Menjalankan Aplikasi

### Opsi 1 — Docker Compose (Direkomendasikan)

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec app npm run migrate:latest
docker compose exec app npm run seed:run
```

Untuk menghentikan container:

```bash
docker compose down
```

### Opsi 2 — Host Lokal + Database/Redis Docker

```bash
docker compose up -d postgres redis
npm install
cp .env.example .env   # Pastikan DB_HOST=localhost dan REDIS_HOST=localhost
npm run migrate:latest
npm run seed:run
npm run dev
```

Server berjalan di `http://localhost:5000`.

### Daftar Skrip NPM

| Command | Fungsi |
| :--- | :--- |
| `npm start` | Menjalankan server (`node src/server.js`) |
| `npm run dev` | Menjalankan server development dengan `nodemon` |
| `npm test` | Menjalankan seluruh unit & integration test (`vitest run`) |
| `npm run test:watch` | Menjalankan Vitest dalam mode watch |
| `npm run migrate:make <nama>` | Membuat file migrasi Knex baru |
| `npm run migrate:latest` | Menjalankan seluruh migrasi terbaru |
| `npm run migrate:rollback` | Mengembalikan batch migrasi terakhir |
| `npm run seed:make <nama>` | Membuat file seeder Knex baru |
| `npm run seed:run` | Mengisi data awal seluruh tabel dari `database/seeds/` |

### Akun Bawaan Seeder (`01_seed_users.js`)

| Role | Email | Password | Status Verifikasi |
| :--- | :--- | :--- | :--- |
| `admin` | `admin@catcafe.com` | `password123` | `true` (siap login) |
| `user` | `john.doe@example.com` | `password123` | `true` (siap login) |
| `user` | `jane@example.com` | `password123` | `false` (uji blokir login belum verifikasi) |

---

## 7. Konvensi API & Keamanan

### Base URL & Autentikasi

- **Base URL**: `http://<host>:<port>/api/v1`
- **Skema Autentikasi**:
  - **User / Admin**: Header `Authorization: Bearer <access_token>` (untuk cookie refresh token, kirim `credentials: 'include'` pada `fetch` / `withCredentials: true` pada Axios).
  - **AI Recommendation Feed & Training Pairs**: Header `x-ai-webhook-secret: <AI_WEBHOOK_SECRET>` (atau Admin JWT pada `/training-pairs`).
  - **RAG Chatbot Feed**: Header `x-rag-webhook-secret: <RAG_WEBHOOK_SECRET>`.

### Standar Format Tanggal, Jam, & Upload

- **Tanggal**: `YYYY-MM-DD` (contoh `2026-12-20`).
- **Jam (`proposed_interview_time`, `scheduled_interview_time`, `reservation_time`)**: 24 jam **`HH:mm`** (contoh `13:00`). Nilai `HH:mm:ss` dari `<input type="time">` (mis. `13:30:00`) otomatis dinormalisasi ke `HH:mm`.
- **Upload Gambar**: `multipart/form-data` (Avatar: field `avatar` maks 2 MB; Kucing: `photos`/`photo` maks 5 file x 5 MB; Shelters/Menus/Promos/Articles: `photos`/`images` maks 5 file x 3 MB; Site Settings hero: `images`/`image` maks 5 file x 5 MB).

### `X-Request-Id` & Korelasi Log

- Setiap request melewati `requestIdMiddleware`: jika header `X-Request-Id` memenuhi pola `/^[a-zA-Z0-9._-]{1,64}$/` nilainya dipakai ulang; jika kosong atau tidak valid, backend membuat ID hex 8-karakter (mis. `3f1c9a2e`).
- ID tersebut dikembalikan pada header response **`X-Request-Id`** (termasuk `exposedHeaders` CORS), field **`request_id`** di payload JSON error, serta dicatat ke seluruh log **Winston** (`[req:<id>]` / JSON `request_id`), **Morgan** (`req=<id>`), dan **`logs/security.log`**.

### Format Response Seragam

**Sukses (Single Item):**
```json
{
  "success": true,
  "message": "User profile retrieved successfully",
  "data": {
    "id": "c76a911a-e8d1-4235-90d2-bfbd718d7f35",
    "full_name": "John Doe",
    "email": "john.doe@example.com",
    "role": "user"
  }
}
```

**Sukses (Paginated List):**
```json
{
  "success": true,
  "message": "Cats retrieved successfully",
  "data": [ "..." ],
  "meta": {
    "page": 1,
    "limit": 12,
    "total": 6,
    "totalPages": 1
  }
}
```

**Error Bisnis Terstruktur (`400` / `409`):**
```json
{
  "success": false,
  "message": "You already have an active adoption ticket (ADP-2026-A1B2C3D4). Only 1 active adoption request is allowed at a time.",
  "code": "ACTIVE_TICKET_LIMIT",
  "request_id": "3f1c9a2e"
}
```

**Error / Validasi Gagal (`422`):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "proposed_interview_time",
      "message": "proposed_interview_time must use 24-hour HH:mm format (e.g. 13:00)"
    }
  ],
  "request_id": "3f1c9a2e"
}
```

### Daftar Kode Error Terstruktur (`ErrorCode` — `src/constants/errorCodes.js`)

Frontend dapat memeriksa field `code` (bersifat opsional, hanya muncul pada error operasional yang terdefinisi; kode raw error PostgreSQL seperti `23505` tidak dikirim ke klien):

| `code` | Status | Kapan Terjadi |
| :--- | :---: | :--- |
| `EMAIL_HAS_PASSWORD` | `409` | Login Google ke email yang sudah punya password & belum ditautkan ke Google |
| `GOOGLE_ACCOUNT_MISMATCH` | `409` | Login Google menemukan akun email tersebut sudah tertaut ke `google_id` berbeda |
| `GOOGLE_ALREADY_LINKED` | `409` | Akun user saat ini sudah terhubung dengan akun Google (`POST /auth/google/link`) |
| `GOOGLE_LINKED_ELSEWHERE` | `409` | Akun atau email Google tersebut sudah dipakai akun user lain |
| `GOOGLE_ONLY_ACCOUNT` | `400` | Login password, forgot password, atau change password pada akun Google-only tanpa password lokal |
| `ACTIVE_TICKET_LIMIT` | `409` | Calon adopter sudah mencapai batas 1 pengajuan adopsi aktif |
| `DUPLICATE_TICKET` | `409` | Calon adopter sudah memiliki tiket aktif untuk kucing yang sama |
| `CAT_NOT_AVAILABLE` | `409` | Kucing tidak berstatus `Tersedia` / sedang diproses tiket lain |
| `INVALID_TRANSITION` | `400` | Pembatalan atau transisi status tiket adopsi tidak diizinkan oleh state machine |
| `WRONG_CURRENT_PASSWORD` | `400` | Kata sandi lama salah saat memanggil `PUT /auth/change-password` |
| `EMAIL_TAKEN` | `409` | Email sudah terdaftar saat registrasi atau pembuatan/pembaruan user oleh Admin |
| `DUPLICATE_MODEL_REVIEW` | `409` | User sudah pernah mengirim ulasan model untuk sesi `preference_id` yang sama |
| `SLUG_LOCKED` | `400` | Admin mencoba mengubah `slug` artikel yang sudah pernah berstatus `Published` |
| `SCREENING_OUTDATED` | `400` | Tiket adopsi yang diajukan tidak lagi sesuai aturan screening terbaru |
| `CAT_AREA_MAX_GUESTS_EXCEEDED` | `422` | Jumlah tamu reservasi `Catroom Area` melebihi batas dinamis `site_settings.cat_area_max_guests` |

> *Catatan*: `POST /api/v1/auth/google/link` tetap mengizinkan penautan akun Google yang berbeda email dengan akun lokal (selama belum dipakai user lain), sedangkan `GOOGLE_ACCOUNT_MISMATCH` dikirim oleh `POST /api/v1/auth/google` ketika `google_id` bentrok.

### Kode Status HTTP

| Kode | Arti | Kondisi Umum |
| :--- | :--- | :--- |
| `200` | OK | Permintaan GET, PUT, PATCH, atau DELETE berhasil |
| `201` | Created | Resource baru berhasil dibuat |
| `400` | Bad Request | Transisi status tidak valid, OTP salah/kedaluwarsa (atau hapus kode setelah 5× salah), format UUID salah (`22P02`), atau JSON rusak |
| `401` | Unauthorized | Token JWT hilang/expired/blacklisted, user sudah terhapus di DB, atau secret webhook salah *(tanpa header/cookie token tidak dicatat sebagai `AUTH_FAILED`)* |
| `403` | Forbidden | Role tidak cukup (`admin` required), bukan pemilik resource, atau email belum diverifikasi |
| `404` | Not Found | Data tidak ditemukan (atau artikel masih `Draft` diakses non-admin) |
| `409` | Conflict | Email/kode duplikat (`23505`), data masih berelasi (`23503`), kucing tidak `Tersedia`, atau user sudah mencapai batas 1 tiket adopsi aktif |
| `422` | Unprocessable Entity | Validasi input Zod gagal |
| `429` | Too Many Requests | Rate limiter terlampaui atau cooldown OTP 60 detik masih aktif |
| `503` | Service Unavailable | Layanan eksternal/secret webhook belum dikonfigurasi pada server |

---

## 8. Referensi Lengkap Endpoint API

### 8.1 Health Check (`/api/v1/health`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | - | Memeriksa status Express, PostgreSQL (`SELECT 1`), Redis (`PING`), serta probe `whatsapp_webhook`, `ai_recommendation`, `ai_chatbot`, `ai_sentiment`, dan `ai_model_review_sentiment`. |

---

### 8.2 Authentication (`/api/v1/auth`)

Endpoint publik pada modul ini dilindungi `authLimiter` (khusus `/resend-verification` & `/forgot-password` dilindungi `otpEmailLimiter` + cooldown Redis 60 detik per email).

| Method | Endpoint | Akses | Body / Header | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | `full_name`, `email`, `password` (min 6), opsional `whatsapp_number`, `city_or_address` | Mendaftarkan user baru (`role: 'user'`, `is_email_verified: false`), mengirim OTP 6 digit ke email (TTL 10m). **Tidak mengembalikan token sebelum verifikasi.** |
| `POST` | `/api/v1/auth/verify-email` | Public | `email`, `otp` (6 digit) | Memverifikasi OTP email (maks **5× percobaan salah** sebelum kode dihapus), mengubah `is_email_verified: true`. |
| `POST` | `/api/v1/auth/resend-verification` | Public | `email` | Mengirim ulang OTP verifikasi (terdapat cooldown 60 detik per email -> `429` + `errors.retry_after_seconds`). |
| `POST` | `/api/v1/auth/login` | Public | `email`, `password` | Autentikasi kredensial (wajib verified). Mengembalikan `data.user` + `data.token` (`15m`) dan menyetel `HttpOnly` cookie `refresh_token` (`7d`). |
| `POST` | `/api/v1/auth/google` | Public | `id_token` | Memverifikasi Google `id_token` (`GOOGLE_CLIENT_ID` wajib di prod, `email_verified` bukan `false`), auto-register (`role: 'user'`, verified) jika belum ada; menolak `409 EMAIL_HAS_PASSWORD` untuk akun password yang belum ditautkan secara manual. |
| `POST` | `/api/v1/auth/refresh` | Cookie `refresh_token` | Cookie `refresh_token` | Mengeluarkan Access Token baru dan merotasi Refresh Token di Redis. Mendeteksi *reuse* dan mencabut semua sesi jika token lama dipakai lagi. |
| `POST` | `/api/v1/auth/forgot-password` | Public | `email` | Mengirim OTP reset password ke akun email terverifikasi (cooldown 60 detik; ditolak `400 GOOGLE_ONLY_ACCOUNT` untuk akun Google-only). |
| `POST` | `/api/v1/auth/reset-password` | Public | `email`, `otp`, `new_password` | Mengubah password menggunakan OTP (maks **5× percobaan salah**) dan mencabut seluruh refresh token aktif user. |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Header `Authorization` | Mengembalikan profil user yang sedang aktif beserta `has_password`, `is_google_linked`, dan `google_email`. |
| `PUT` | `/api/v1/auth/change-password` | Bearer JWT | `old_password`, `new_password` | Mengubah password (wajib email terverifikasi, bukan akun Google-only) & mencabut seluruh sesi refresh token. |
| `POST` | `/api/v1/auth/set-password` | Bearer JWT | `new_password` | Menambahkan password lokal pertama kali khusus akun Google-only (`has_password: false`). |
| `POST` | `/api/v1/auth/google/link` | Bearer JWT | `id_token` | Menautkan akun Google secara manual ke akun yang sedang login (mengizinkan Gmail berbeda email; menolak `409 GOOGLE_ALREADY_LINKED` / `GOOGLE_LINKED_ELSEWHERE`). |
| `POST` | `/api/v1/auth/logout` | Bearer JWT | Header `Authorization` + opsional cookie | Memasukkan Access Token ke blacklist Redis, mencabut Refresh Token aktif, dan menghapus cookie `refresh_token`. |

---

### 8.3 Users & Profile (`/api/v1/users`)

Seluruh route wajib menyertakan Bearer JWT. Route `/me` dipakai pengguna biasa untuk profilnya sendiri; operasi berbasis `:id` dikunci khusus **Admin Only** untuk mencegah IDOR.

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users/me` | Authenticated | — | Mengambil profil diri sendiri (`req.user`). |
| `PUT` | `/api/v1/users/me` | Authenticated | Opsional: `full_name`, `whatsapp_number`, `city_or_address`, `avatar_url` | Memperbarui profil diri sendiri dan menginvalidasi cache Redis `user:profile:<id>`. |
| `PUT` | `/api/v1/users/me/avatar` | Authenticated | `multipart/form-data` key `avatar` (maks 2 MB) | Upload gambar (JPEG/PNG/WebP/GIF), crop 500x500 WebP fokus wajah di Cloudinary, hapus avatar lama. |
| `GET` | `/api/v1/users` | **Admin Only** | Query: `page=1`, `limit=10` | Daftar seluruh pengguna terpaginasi. |
| `GET` | `/api/v1/users/:id` | **Admin Only** | Param `id` (UUID) | Detail satu pengguna berdasarkan UUID (*Redis Cache-Aside*). |
| `POST` | `/api/v1/users` | **Admin Only** | `full_name`, `email`, `password`, opsional `role` (`user`/`admin`), kontak | Admin membuat akun langsung (`is_email_verified: true`). |
| `PUT` | `/api/v1/users/:id` | **Admin Only** | Param `id` (UUID); body: `full_name`, `email`, `role`, kontak | Admin memperbarui profil/role pengguna lain & menginvalidasi cache. |
| `DELETE` | `/api/v1/users/:id` | **Admin Only** | Param `id` (UUID) | Menghapus pengguna & menginvalidasi cache Redis. |

---

### 8.4 Admin Dashboard (`/api/v1/dashboard`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/summary` | **Admin Only** | — | Mengembalikan ringkasan KPI seluruh modul dalam satu panggilan API untuk halaman awal Admin Dashboard. |

<details>
<summary>Contoh Response `GET /api/v1/dashboard/summary`</summary>

```json
{
  "success": true,
  "message": "Admin dashboard summary retrieved successfully",
  "data": {
    "cats": { "total": 6, "available": 4, "in_process": 1, "adopted": 0, "unavailable": 1 },
    "adoptions": {
      "total_tickets": 3,
      "pending_wa": 1,
      "scheduled": 1,
      "interview_done": 0,
      "approved": 1,
      "red_flag_active": 1
    },
    "reservations": { "total": 5, "pending": 2, "confirmed": 2, "today": 1 },
    "feedbacks": { "total": 10, "average_rating": 4.7, "positive": 8, "neutral": 1, "negative": 1 },
    "users": { "total": 12, "verified": 10, "admins": 2 }
  }
}
```
</details>

---

### 8.5 Partner Shelters (`/api/v1/shelters`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/shelters` | Public | Query: `page=1`, `limit=10`, `is_active` (`true`/`false`), `search` | Mengambil daftar mitra shelter berhalaman. |
| `GET` | `/api/v1/shelters/import/template` | **Admin Only** | Query: `format` (`xlsx` atau `csv`) | Mengunduh file template siap isi untuk bulk import shelter. |
| `GET` | `/api/v1/shelters/:id` | Public | Param `id` (UUID) | Detail shelter beserta list `photo_urls` (*Redis Cache-Aside*). |
| `POST` | `/api/v1/shelters/import` | **Admin Only** | `form-data` key `file` (`.xlsx`/`.xls`/`.csv`, maks 5 MB) | Bulk import shelter (kolom: `name`, `story`, `contact_info`, `address`/`alamat`, `google_maps_url`/`maps_url`/`google_maps`, `donation_accounts`, `is_active`, `photo_urls`). |
| `POST` | `/api/v1/shelters` | **Admin Only** | JSON atau `form-data` (`photos`/`photo`, maks 5 x 3 MB): `name`, `story`, opsional `contact_info`, `address`, `google_maps_url`, `donation_accounts` (maks 10 `[{ bank_name, account_number, account_name }]`), `is_active`, `photo_urls` | Menambahkan mitra shelter baru beserta lokasi, rekening/e-wallet donasi, dan foto ke Cloudinary (`photo_url` sinkron dengan index `0`). |
| `PUT` | `/api/v1/shelters/:id` | **Admin Only** | Param `id` (UUID); JSON atau `form-data` | Memperbarui data shelter (termasuk `address`, `google_maps_url`, `donation_accounts`; kirim `""`/`null` untuk mengosongkan) dan mengganti foto lama jika file baru diunggah. |
| `PUT` | `/api/v1/shelters/:id/photo` | **Admin Only** | `form-data` key `photos`/`photo` (maks 5 x 3 MB) | Mengganti seluruh daftar foto shelter di Cloudinary. |
| `DELETE` | `/api/v1/shelters/:id` | **Admin Only** | Param `id` (UUID) | Menghapus shelter, menghapus aset Cloudinary, dan menginvalidasi cache. |

---

### 8.6 Cat Catalog & AI Sync (`/api/v1/cats`)

Menyimpan 23 kolom Data Dictionary tim Data Science (`cat_code` otomatis `BK001`, `age_category` otomatis `Kitten`/`Remaja`/`Dewasa` dari `birth_year` jika dikosongkan). Setiap operasi tulis Admin memicu webhook ke `AI_CAT_WEBHOOK_URL`.

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/cats` | Public | Query: `page=1`, `limit=12`, `status`, `age_category`, `gender`, `is_in_cafe` (`Ya`/`Tidak`), `energy_level` (`Rendah`/`Tinggi`), `shelter_id`, `include_deceased` (`true`/`false`), `search`, `sort_by`/`sort` (`cat_code`/`name`/`created_at`), `sort_order`/`order` (`asc`/`desc`) | Daftar katalog kucing lengkap dengan array relasi `photos` & `shelter`. |
| `GET` | `/api/v1/cats/:idOrCode` | Public / Optional JWT | Param `idOrCode` (UUID atau `BK001`) | Detail profil kucing (*Redis Cache-Aside*). Jika user login dan memiliki hasil rekomendasi aktif, mengembalikan field tambahan `my_recommendation`. |
| `POST` | `/api/v1/cats` | **Admin Only** | JSON atau `form-data` (`photos`/`photo` maks 5 x 5 MB) | Tambah kucing baru (wajib `name`, `birth_year`, `gender`, `story`, `care_needs`; `weight_kg` opsional/nullable) + picu webhook `cat.created`. |
| `PUT` | `/api/v1/cats/:id` | **Admin Only** | Param `id` (UUID); JSON atau `form-data` | Update profil kucing; memicu webhook `cat.status_changed` jika status berubah atau `cat.updated`. |
| `PATCH` | `/api/v1/cats/:id/status` | **Admin Only** | `status` (`Tersedia`/`Dalam proses`/`Diadopsi`/`Tidak Tersedia`), opsional `is_in_cafe`, `deceased_date` | Ubah status adopsi / ketersediaan di kafe / tanggal meninggal + picu webhook `cat.status_changed`. |
| `PUT` | `/api/v1/cats/:id/photos` | **Admin Only** | `form-data` key `photos`/`photo` (maks 5 x 5 MB) | Ganti seluruh galeri foto `cat_photos` dan foto utama `photo_url`. |
| `DELETE` | `/api/v1/cats/:id` | **Admin Only** | Param `id` (UUID) | Hapus profil kucing, `cat_photos`, gambar Cloudinary, cache Redis + picu webhook `cat.deleted`. |
| `GET` | `/api/v1/cats/ai-feed` | **AI Model Secret** | Header `x-ai-webhook-secret`; Query: `status`, `updated_after`, `include_deceased` | Feed data bersih 23 kolom Data Dictionary untuk sinkronisasi layanan AI Rekomendasi. |
| `GET` | `/api/v1/cats/ai-feed/:idOrCode` | **AI Model Secret** | Header `x-ai-webhook-secret`; Param `idOrCode` | Mengambil satu baris profil kucing bersih untuk model AI. |

---

### 8.7 Adoption Flow & AI Matchmaking (`/api/v1/adoptions`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/adoptions/form-options` | Public | — | Mengembalikan daftar pilihan resmi form Step 1 & Step 2 (`occupations` kategori `safe`/`yellow`/`red`, `adoption_reasons`, `housing_types`, dll.). |
| `POST` | `/api/v1/adoptions/preferences` | Authenticated User (Step 1) | 10 fitur gaya hidup (lihat contoh JSON) | Menyimpan `user_preferences`, meng-encode vektor 15-bit, mengambil rekomendasi dari **HF Recommendation AI** (fallback otomatis ke engine lokal jika error/`cat_id` tidak cocok DB), menyimpan `ai_recommendations` + `ai_training_pairs`. |
| `GET` | `/api/v1/adoptions/preferences/me` | Authenticated User | — | Mengambil kuesioner preferensi aktif terakhir milik user. |
| `GET` | `/api/v1/adoptions/recommendations/me` | Authenticated User | — | Mengambil ranking rekomendasi AI terakhir beserta `recommendation_source`, `recommendation_source_note`, dan `score_source` per kucing. |
| `POST` | `/api/v1/adoptions/tickets` | Authenticated User (Step 2) | `cat_id` **atau** `recommendation_id` + 5 Hard Filter + `is_commitment_agreed: true` + opsional `proposed_interview_date` (`YYYY-MM-DD`) & `proposed_interview_time` (`HH:mm`) | Membuat tiket 8-hex (`ADP-YYYY-XXXXXXXX`) dalam transaksi atomik (`forUpdate()`, maks **1 tiket aktif/user**). Kucing tetap `Tersedia` sampai Admin menyepakati jadwal; mengembalikan `whatsapp_confirmation_url` & mengirim alert WA admin. |
| `GET` | `/api/v1/adoptions/tickets/me` | Authenticated User | Query: `page=1`, `limit=10`, `status` | Daftar riwayat tiket user beserta objek `cat` (`id`, `cat_code`, `name`, `photo_url`, `age_category`, `gender`, `status`). |
| `PATCH` | `/api/v1/adoptions/tickets/:id/cancel` | Authenticated User (Owner) | Param `id` (UUID) | Membatalkan tiket selama status masih `Menunggu Konfirmasi WA` atau `Jadwal Wawancara Disepakati`; otomatis mengembalikan status kucing ke `Tersedia` (+ webhook AI) jika tidak ada tiket aktif lain. |
| `GET` | `/api/v1/adoptions/tickets` | **Admin Only** (Step 3) | Query: `page=1`, `limit=10`, `status`, `risk_level`, `has_red_flag` (`true`/`false`), `readiness_level`, `sort_by` (`priority`/`newest`), `cat_id`, `search` | Daftar seluruh tiket pengajuan adopsi untuk Dashboard Admin beserta objek `cat` (default urut prioritas `readiness_level`). |
| `GET` | `/api/v1/adoptions/tickets/:id` | Owner atau **Admin** | Param `id` (UUID) | Detail lengkap tiket: kontak pemohon, objek `cat`, `preference_summary` (atau `null`), `recommendation_summary` (atau `null`), `red_flag_reasons`, dan jadwal wawancara. |
| `PATCH` | `/api/v1/adoptions/tickets/:id` | **Admin Only** (Step 3) | Opsional: `status`, `scheduled_interview_date`, `scheduled_interview_time` (`HH:mm` / `null`), `admin_notes`, `return_reason` (wajib jika `Dikembalikan`) | Mengelola state machine tiket (`Jadwal Wawancara Disepakati` mengunci kucing ke `Dalam proses`), sinkronisasi `cats.status` + webhook AI, serta mencatat outcome (`1.0`/`0.0`) ke `ai_training_pairs`. |
| `GET` | `/api/v1/adoptions/training-pairs` | **Admin** atau **AI Model Secret** | Query: `page=1`, `limit=50` (maks 200), `labeling_source` | Mengambil dataset pasangan training (`feature_snapshot` 20 fitur + `target_kecocokan`) untuk retraining model AI. |
| `POST` | `/api/v1/adoptions/reviews` | Authenticated User | `rating` (`1`–`5`), `comment` (`3`–`2000`), opsional `preference_id` (default preferensi aktif terakhir) | Mengirim ulasan model rekomendasi AI (maks 1 ulasan per `preference_id` -> `409 DUPLICATE_MODEL_REVIEW`) dan menganalisis sentimen via `MODEL_REVIEW_SENTIMENT_BASE_URL/predict` (fallback rating bila kosong/offline). |
| `GET` | `/api/v1/adoptions/reviews/me` | Authenticated User | Query: `page=1`, `limit=10`, `preference_id` | Mengambil riwayat ulasan model rekomendasi milik user yang sedang login. |
| `GET` | `/api/v1/adoptions/reviews` | **Admin Only** | Query: `page=1`, `limit=10`, `rating`, `sentiment_label`, `needs_review` (`true`/`false`), `search` | Daftar seluruh ulasan model rekomendasi kucing beserta skor sentimen dan flag `needs_review`. |
| `GET` | `/api/v1/adoptions/reviews/summary` | **Admin Only** | — | Ringkasan `total_reviews`, `average_rating`, `average_sentiment_score_0_100`, distribusi sentimen, & `needs_review_count`. |
| `POST` | `/api/v1/adoptions/reviews/:id/analyze` | **Admin Only** | Param `id` (UUID) | Memicu analisis ulang sentimen ulasan model melalui `MODEL_REVIEW_SENTIMENT_BASE_URL/predict`. |
| `DELETE` | `/api/v1/adoptions/reviews/:id` | **Admin Only** | Param `id` (UUID) | Menghapus ulasan model rekomendasi. |

**Enum & Aturan Evaluasi Flag Adopsi:**
- **Step 1 (`createPreferenceSchema`)**:
  - `housing_type`: `Rumah tapak` | `Apartemen` | `Kontrakan` *(Flag Kuning)* | `Kost` *(Flag Merah)*
  - `care_location`: array atau string dipisah `;` / `,` dari `Indoor`, `Semi-Outdoor`, `Outdoor` *(minimal 1)*
  - `existing_cat_count`: `0` | `1-2` | `3-5` | `>5` *(Flag Merah)*
  - `has_children` & `cat_experience`: `0` | `1` *(menerima `true`/`false`/`Ya`/`Tidak`; `cat_experience = 0` memicu Flag Kuning)*
  - `daily_alone_hours`: `0-4` | `5-8` | `>8`
  - `pref_friendly`: integer `1`–`5`; `pref_energy`: `1` (`Tenang`) | `2` (`Aktif`); `pref_gender`: `Jantan` | `Betina` | `Tidak Ada`; `pref_age`: `Kitten` | `Remaja` | `Dewasa` | `Tidak Ada`
- **Step 2 (`createTicketSchema`)**:
  - `financial_readiness`: `Ya` | `Tidak` *(Flag Merah)*
  - `existing_cats_sterilized`: `Sudah` | `Belum` *(Flag Merah)* | `Tidak punya`
  - `occupation`: 12 pilihan atau free-text *(Aman: Karyawan Swasta, PNS/ASN, TNI/Polri, BUMN/BUMD, Wiraswasta, Profesional, Pensiunan; Flag Kuning: Pelajar/Mahasiswa, Pekerja Lepas (Freelancer), Ibu Rumah Tangga (IRT), atau free-text; Flag Merah: Belum / Tidak Bekerja)*
  - `adoption_reason`: `Teman keluarga` | `Suka kucing` | `Menambah koleksi` *(Flag Merah)* | free-text min 3 karakter *(Flag Kuning)*
  - `readiness_level`: `Sangat siap` | `Jangka dekat` | `Masih jauh` *(Flag Kuning)* | `Tidak Siap` *(Flag Merah)*
- **Transisi Status Tiket (Step 3 Admin)**:
  - `Menunggu Konfirmasi WA` -> `Jadwal Wawancara Disepakati` | `Ditolak` | `Dibatalkan`
  - `Jadwal Wawancara Disepakati` -> `Wawancara Selesai` | `Ditolak` | `Dibatalkan`
  - `Wawancara Selesai` -> `Disetujui (Diadopsi)` | `Ditolak`
  - `Disetujui (Diadopsi)` -> `Dikembalikan` *(wajib mengisi `return_reason`)*

<details>
<summary>Contoh Payload Step 1 (`POST /preferences`) & Step 2 (`POST /tickets`)</summary>

```json
// Step 1: POST /api/v1/adoptions/preferences
{
  "housing_type": "Rumah tapak",
  "care_location": ["Indoor", "Semi-Outdoor"],
  "existing_cat_count": "1-2",
  "has_children": 0,
  "cat_experience": 1,
  "daily_alone_hours": "0-4",
  "pref_friendly": 5,
  "pref_energy": 2,
  "pref_gender": "Jantan",
  "pref_age": "Remaja"
}
```

```json
// Step 2: POST /api/v1/adoptions/tickets (bisa kirim cat_id langsung atau recommendation_id)
{
  "cat_id": "10000000-0000-4000-8000-000000000002",
  "financial_readiness": "Ya",
  "existing_cats_sterilized": "Sudah",
  "occupation": "Karyawan Swasta",
  "adoption_reason": "Teman keluarga",
  "readiness_level": "Sangat siap",
  "is_commitment_agreed": true,
  "proposed_interview_date": "2026-12-20",
  "proposed_interview_time": "13:00"
}
```
</details>

---

### 8.8 Cafe Menus (`/api/v1/menus`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/menus` | Public | Query: `page=1`, `limit=10`, `category`, `is_available`, `is_best_seller`, `search` | Daftar menu makanan, minuman, snack, dan paket Catroom. |
| `GET` | `/api/v1/menus/import/template` | **Admin Only** | Query: `format` (`xlsx` atau `csv`) | Download template bulk import menu (termasuk kolom `variants` dan `is_best_seller`). |
| `GET` | `/api/v1/menus/:id` | Public | Param `id` (UUID) | Detail menu berdasarkan UUID (*Redis Cache-Aside*). |
| `POST` | `/api/v1/menus/import` | **Admin Only** | `form-data` key `file` (`.xlsx`/`.xls`/`.csv`, maks 5 MB) | Bulk import daftar menu kafe (mendukung `variants`/`varian` format `R:28000; L:32000` atau JSON string, dan `is_best_seller`/`best_seller`). |
| `POST` | `/api/v1/menus` | **Admin Only** | JSON atau `form-data` (`images`/`image` maks 5 x 3 MB): `name`, `category`, `price` (opsional jika `variants` diisi), opsional `variants` (maks 10 `[{ label, price }]`, label unik), `description`, `is_available`, `is_best_seller` (default `false`), `image_urls` | Tambah item menu baru beserta foto Cloudinary (`price` otomatis memakai harga varian terendah jika dikosongkan). |
| `PUT` | `/api/v1/menus/:id` | **Admin Only** | Param `id` (UUID); JSON atau `form-data` | Memperbarui data/harga/`variants`/`is_best_seller` menu (`price` ikut sinkron ke varian terendah jika `variants` diubah tanpa `price`) & menginvalidasi cache menu + `site_settings`. |
| `PATCH` | `/api/v1/menus/:id/best-seller` | **Admin Only** | Param `id` (UUID); opsional JSON `{ "is_best_seller": true | false }` | Set nilai eksplisit atau auto-toggle `is_best_seller` bila body dikosongkan. |
| `PUT` | `/api/v1/menus/:id/images` | **Admin Only** | `form-data` key `images`/`image` (maks 5 x 3 MB) | Mengganti seluruh list foto menu di Cloudinary. |
| `DELETE` | `/api/v1/menus/:id` | **Admin Only** | Param `id` (UUID) | Menghapus menu & aset gambar Cloudinary + invalidasi cache menu & `site_settings`. |

---

### 8.9 Cafe Promos (`/api/v1/promos`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/promos` | Public | Query: `page=1`, `limit=10`, `is_active`, `active_now` (`true`), `search` | Daftar promo (`active_now=true` memfilter promo yang berlaku pada hari ini). |
| `GET` | `/api/v1/promos/import/template` | **Admin Only** | Query: `format` (`xlsx` atau `csv`) | Download template bulk import promo. |
| `GET` | `/api/v1/promos/:id` | Public | Param `id` (UUID) | Detail promo (*Redis Cache-Aside*). |
| `POST` | `/api/v1/promos/import` | **Admin Only** | `form-data` key `file` (`.xlsx`/`.xls`/`.csv`, maks 5 MB) | Bulk import promo kafe. |
| `POST` | `/api/v1/promos` | **Admin Only** | JSON atau `form-data` (`images`/`image` maks 5 x 3 MB): `title`, `start_date`, `end_date` (`>= start_date`), opsional `description`, `is_active`, `image_urls` | Buat promo baru dengan validasi rentang tanggal. |
| `PUT` | `/api/v1/promos/:id` | **Admin Only** | Param `id` (UUID); JSON atau `form-data` | Update detail atau status promo. |
| `PUT` | `/api/v1/promos/:id/images` | **Admin Only** | `form-data` key `images`/`image` (maks 5 x 3 MB) | Ganti seluruh poster/banner promo di Cloudinary. |
| `DELETE` | `/api/v1/promos/:id` | **Admin Only** | Param `id` (UUID) | Hapus promo & aset Cloudinary. |

---

### 8.10 Educational Articles (`/api/v1/articles`)

Artikel berstatus `Draft` hanya dapat dilihat oleh Admin (`optionalAuthenticate`).

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/articles` | Public / Optional JWT | Query: `page=1`, `limit=10`, `category`, `status` *(Admin only)*, `tag`, `search` | Non-admin selalu difilter ke `status: 'Published'`; mendukung filter `?tag=` dan `search` mencakup `focus_keyword`. |
| `GET` | `/api/v1/articles/:idOrSlug` | Public / Optional JWT | Param `idOrSlug` (UUID atau SEO slug) | Detail artikel (*Redis Cache-Aside*). Mengembalikan `404` jika status artikel `Draft` dan pemanggil bukan Admin. |
| `POST` | `/api/v1/articles/content-images` | **Admin Only** | `form-data` key `image`/`images`/`file` (maks 5 x 3 MB) | Mengunggah gambar konten inline untuk isi artikel ke Cloudinary (`cat-cafe/articles/content`) dan mengembalikan `url`, `public_id`, `width`, `height`, serta array `images`. |
| `POST` | `/api/v1/articles` | **Admin Only** | JSON atau `form-data` (`images`/`image` maks 5 x 3 MB): `title`, `content` (HTML disanitasi `sanitize-html`, atribut `class` saja, `<img>` khusus `https://res.cloudinary.com/`), opsional `slug`, `category`, `excerpt`, `status`, `meta_title`, `meta_description`, `focus_keyword`, `tags` (maks 10), `is_noindex`, `image_urls` | Membuat artikel, menghasilkan slug unik otomatis, dan mengisi `published_at` saat `Published`. |
| `PUT` | `/api/v1/articles/:id` | **Admin Only** | Param `id` (UUID); JSON atau `form-data` | Memperbarui artikel, sanitasi `content`, & metadata SEO (`slug` terkunci setelah pernah `Published` agar URL SEO tidak patah). |
| `PUT` | `/api/v1/articles/:id/images` | **Admin Only** | `form-data` key `images`/`image` (maks 5 x 3 MB) | Mengganti seluruh gambar galeri artikel di Cloudinary. |
| `DELETE` | `/api/v1/articles/:id` | **Admin Only** | Param `id` (UUID) | Menghapus artikel beserta gambar galeri (`image_urls`) dan gambar inline `https://res.cloudinary.com/` di `content`. |

---

### 8.11 Site Settings (`/api/v1/site-settings`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/site-settings` | Public | - | Mengambil konfigurasi situs singleton (`cafe_name`, `logo_url`, `tagline`, `hero_image_urls`, `address`, `google_maps_url`, `opening_hours`, `whatsapp_number`, `adoption_whatsapp_number`, `email_contact`, `instagram_handle`, `cat_area_htm`, `cat_area_htm_promos` terhidrasi detail menu & total harga, `cat_area_htm_note`, `cat_area_max_guests`, `cat_area_rules`, `chatbot_knowledge_base`, SEO default). |
| `PUT` | `/api/v1/site-settings` | **Admin Only** | JSON atau `form-data` (`images`/`image` maks 5 x 5 MB, opsional `logo` maks 2 MB) | Memperbarui informasi kafe, nomor WhatsApp reservasi/adopsi (dipakai link WA & fallback `WA-Service`), logo situs/email, pengaturan HTM & kapasitas Cat Area, serta knowledge dasar. |
| `PUT` | `/api/v1/site-settings/hero-images` | **Admin Only** | `form-data` key `images`/`image` (maks 5 x 5 MB) | Mengganti daftar foto slider Hero Section di Cloudinary. |
| `PUT` | `/api/v1/site-settings/logo` | **Admin Only** | `form-data` key `logo` (maks 2 MB) | Mengunggah logo kafe ke Cloudinary (PNG untuk kompatibilitas email) dan mengganti `site_settings.logo_url`. |

<details>
<summary>Contoh Payload `cat_area_htm_promos` pada `PUT /api/v1/site-settings`</summary>

```json
{
  "cat_area_htm": 30000,
  "cat_area_htm_promos": [
    {
      "title": "Paket Berdua Hemat",
      "htm_quantity": 2,
      "price": 120000,
      "note": "Untuk 2 orang, durasi 1 jam",
      "items": [
        { "menu_id": "11111111-1111-4111-8111-111111111111", "variant_label": "L", "quantity": 2 }
      ],
      "choice_groups": []
    },
    {
      "title": "Paket Plong",
      "htm_quantity": 1,
      "price": 58000,
      "note": null,
      "items": [],
      "choice_groups": [
        {
          "label": "Minuman Pilihan",
          "pick_count": 1,
          "options": [
            { "menu_id": "22222222-2222-4222-8222-222222222222", "variant_label": null },
            { "menu_id": "33333333-3333-4333-8333-333333333333", "variant_label": "R" }
          ]
        }
      ]
    }
  ],
  "cat_area_htm_note": "Durasi 1 jam, wajib memakai kaos kaki.",
  "cat_area_max_guests": 6,
  "cat_area_rules": [
    {
      "title": "Wajib Melepas Alas Kaki & Memakai Kaos Kaki",
      "description": "Kaos kaki dan sandal khusus tersedia di area masuk."
    }
  ]
}
```

BE memvalidasi keberadaan setiap `menu_id` serta `variant_label` opsional terhadap `menu.variants` baik pada `items` maupun `choice_groups[].options` (unik per kombinasi `(menu_id, variant_label)` dalam satu list/grup), memakai harga varian terpilih sebagai `unit_price` (fallback ke `menu.price` bila `variant_label` kosong/`null`), serta otomatis menghitung `htm_total`, `items_total`, `min_subtotal`/`max_subtotal` per grup pilihan, `normal_price` (`normal_price_min`/`normal_price_max`), `price` (fallback ke `normal_price` jika dikosongkan dan `cat_area_htm` tersedia), dan `savings` (`savings_min`/`savings_max`) pada respons `GET`/`PUT /api/v1/site-settings`.
</details>

---

### 8.12 Cafe Table Reservations (`/api/v1/reservations`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/reservations` | Public / Optional JWT | `customer_name`, `whatsapp_number`, `reservation_date` (`YYYY-MM-DD`), `reservation_time` (`HH:mm`), opsional `customer_email`, `guest_count` (`1`-`30`, default `2`), `table_area`, `special_requests` | Membuat booking meja (Guest `user_id: null` atau User Login), memvalidasi `cat_area_max_guests` untuk `Catroom Area` (`422 CAT_AREA_MAX_GUESTS_EXCEEDED`), menerbitkan kode 8-hex (`RSV-YYYY-XXXXXXXX`), `whatsapp_confirmation_url` (`null` jika WA unset), & email bukti `created` bila `customer_email` ada. |
| `GET` | `/api/v1/reservations/code/:code` | Public *(Rate Limited 20/15m)* | Param `code` (`RSV-2026-A1B2C3D4`) | Cek status reservasi publik tanpa PII: mengembalikan `reservation_code`, `customer_name` disingkat (`Nadia P.`), `reservation_date`, `reservation_time`, `guest_count`, `table_area`, `table_number`, dan `status`. |
| `GET` | `/api/v1/reservations/me` | Authenticated User | Query: `page=1`, `limit=10`, `status` | Melihat riwayat reservasi meja milik akun yang sedang login. |
| `PATCH` | `/api/v1/reservations/:id/cancel` | Authenticated User (Owner) | Param `id` (UUID) | User membatalkan reservasi miliknya sendiri selama status masih `Menunggu Konfirmasi` atau `Dikonfirmasi` + kirim email `cancelled` (`cancelledBy: 'user'`). |
| `GET` | `/api/v1/reservations` | **Admin Only** | Query: `page=1`, `limit=10`, `status`, `reservation_date`, `search` | Daftar seluruh reservasi masuk di kafe. |
| `GET` | `/api/v1/reservations/:id` | **Admin Only** | Param `id` (UUID) | Detail reservasi meja berdasarkan UUID. |
| `PUT` | `/api/v1/reservations/:id` | **Admin Only** | `status` (`Menunggu Konfirmasi`/`Dikonfirmasi`/`Selesai`/`Dibatalkan`/`Tidak Hadir`), `table_number`, `table_area`, `reservation_date`, `reservation_time` (`HH:mm`), `guest_count`, `admin_notes` | Mengonfirmasi reservasi, mengalokasikan nomor meja, atau mengubah jadwal/status (turut memvalidasi `cat_area_max_guests` bila `Catroom Area`); otomatis mengirim email `confirmed` (beserta alamat, Google Maps, & Google Calendar) atau `cancelled` (`cancelledBy: 'admin'`). |
| `DELETE` | `/api/v1/reservations/:id` | **Admin Only** | Param `id` (UUID) | Menghapus data reservasi meja. |

---

### 8.13 Customer Feedbacks & Sentiment AI — Ulasan Kafe (`/api/v1/feedbacks`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/feedbacks` | Public | Query: `page=1`, `limit=10`, `rating` (1–5), `sentiment_label` (`Positif`/`Netral`/`Negatif`), `search` | Daftar ulasan pengunjung kafe beserta hasil analisis sentimennya (tanpa `user_id`). |
| `GET` | `/api/v1/feedbacks/summary` | Public | — | Ringkasan `total_reviews`, `average_rating`, `positive_count`, `neutral_count`, dan `negative_count`. |
| `GET` | `/api/v1/feedbacks/:id` | Public | Param `id` (UUID) | Detail satu ulasan pelanggan (tanpa `user_id`). |
| `POST` | `/api/v1/feedbacks` | Public / Optional JWT | `customer_name`, `rating` (int `1`-`5`), opsional `comment` (maks `2000` karakter) | Menyimpan ulasan dan otomatis memanggil **Sentiment AI** (`/predict`) jika `comment` diisi untuk mengisi `sentiment_label` & `sentiment_confidence` (fallback berbasis rating bila AI offline/timeout atau komentar kosong). |
| `PATCH` | `/api/v1/feedbacks/:id/sentiment` | **Admin Only** | `sentiment_label` (`Positif`/`Netral`/`Negatif`), opsional `sentiment_confidence` (`0`-`1`), `is_wa_notified` | Koreksi manual label sentimen atau tandai sudah ditindaklanjuti via WA. |
| `POST` | `/api/v1/feedbacks/:id/analyze` | **Admin Only** | Param `id` (UUID) | Memicu analisis ulang komentar ulasan yang tersimpan ke layanan Sentiment AI (mengembalikan `400` jika komentar kosong). |
| `DELETE` | `/api/v1/feedbacks/:id` | **Admin Only** | Param `id` (UUID) | Menghapus ulasan pelanggan. |

---

### 8.14 Chatbot AI RAG & Knowledge (`/api/v1/rag`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/rag/documents` | **RAG Webhook Secret** | Header `x-rag-webhook-secret`; Query: `sources`, `updated_after` | Mengambil dokumen teks bersih teragregasi dari `site_settings`, `chatbot_knowledge` (`is_active = true`), `menus`, `promos`, `shelters`, `articles`, **`faqs` (`is_active = true`)**, dan **`cats` (non-almarhum)** untuk indexing Vector DB. |
| `GET` | `/api/v1/rag/knowledge/:id` | **RAG Webhook Secret** | Header `x-rag-webhook-secret`; Param `id` (UUID) | Mengambil satu dokumen `chatbot_knowledge` aktif (*Redis Cache-Aside*). |
| `GET` | `/api/v1/rag/knowledge` | **Admin Only** | Query: `page=1`, `limit=10`, `category` (`FAQ & Umum`, `Aturan Kafe`, `Panduan Adopsi`, `Event`, `Operasional`), `is_active`, `search` | Daftar entri knowledge base tambahan di Dashboard Admin. |
| `POST` | `/api/v1/rag/knowledge` | **Admin Only** | JSON atau `form-data` (`.txt`/`.md` key `file` maks 2 MB): `title`, `category`, `content`, `tags`, `is_active` | Menambah knowledge baru dan memicu webhook `knowledge.created` ke `RAG_WEBHOOK_URL`. |
| `PUT` | `/api/v1/rag/knowledge/:id` | **Admin Only** | Param `id` (UUID); JSON atau `form-data` | Memperbarui knowledge & memicu webhook `knowledge.updated`. |
| `DELETE` | `/api/v1/rag/knowledge/:id` | **Admin Only** | Param `id` (UUID) | Menghapus knowledge, membersihkan cache, & memicu webhook `knowledge.deleted`. |

---

### 8.15 Security Logs & IP Tracking (`/api/v1/security`)

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/security/logs` | **Admin Only** | Query: `limit=50` (maks 200), `event` (`RATE_LIMIT_EXCEEDED`, `AUTH_FAILED`, `ACCESS_FORBIDDEN`, `REFRESH_TOKEN_REUSE`, `SUSPICIOUS_PROBE`), `ip`, `level` (`warn`/`error`) | Membaca log insiden keamanan terbaru beserta `request_id` (buffer memori + file `logs/security.log`). |
| `GET` | `/api/v1/security/summary` | **Admin Only** | — | Ringkasan total event, jumlah alert `SUSPECTED_BRUTE_FORCE_OR_ABUSE` (`strikes_15m >= 10`), distribusi event, dan Top 10 IP terbanyak. |

---

### 8.16 Frequently Asked Questions (`/api/v1/faqs`)

Enum `category` dikunci ke: `Umum`, `Adopsi`, `Kafe & Reservasi`, `Catroom`. FAQ aktif (`is_active = true`) otomatis ikut ditarik pada sumber `faqs` di `GET /api/v1/rag/documents`.

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/faqs` | Public / Optional JWT | Query: `page=1`, `limit=20`, `category`, `is_active` *(Admin only)*, `search` | Daftar FAQ urut `display_order ASC, created_at ASC`. Non-admin selalu difilter ke `is_active = true`. |
| `GET` | `/api/v1/faqs/:id` | Public / Optional JWT | Param `id` (UUID) | Detail 1 FAQ (*Redis Cache-Aside*). Mengembalikan `404` bila `is_active = false` untuk non-admin. |
| `POST` | `/api/v1/faqs` | **Admin Only** | `question` (`5`–`300`), `answer` (`5`–`5000`), opsional `category` (default `Umum`), `display_order` (int `>= 0`), `is_active` | Menambahkan item FAQ baru. |
| `PUT` | `/api/v1/faqs/:id` | **Admin Only** | Param `id` (UUID); body opsional sama seperti `POST` | Memperbarui FAQ & menginvalidasi cache Redis. |
| `DELETE` | `/api/v1/faqs/:id` | **Admin Only** | Param `id` (UUID) | Menghapus FAQ & menginvalidasi cache Redis. |

### 8.17 WhatsApp Admin Control (`/api/v1/whatsapp`)

Seluruh endpoint di bawah ini memproksikan permintaan ke layanan terpisah `cuking-wa` menggunakan `WA_WEBHOOK_URL` dan `x-wa-webhook-secret`.

| Method | Endpoint | Akses | Parameter / Body | Deskripsi & Perilaku |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/whatsapp/status` | **Admin Only** | - | Mengambil status koneksi WhatsApp (`state`, `ready`, `connected_number`, `pending_queue_count`, `qr_data_url` PNG Base64 saat menunggu scan). |
| `POST` | `/api/v1/whatsapp/reset` | **Admin Only** | - | Mereset sesi WhatsApp di `cuking-wa` agar Admin dapat memindai ulang QR code baru dari dashboard. |
| `POST` | `/api/v1/whatsapp/test` | **Admin Only** | `to` (nomor tujuan WA), opsional `message` | Mengirim pesan tes melalui `cuking-wa` untuk memastikan koneksi WhatsApp aktif. |

---

## 9. Kontrak Integrasi Layanan AI & Webhook

| Layanan AI | Arah & Endpoint | Header Autentikasi | Payload & Fallback |
| :--- | :--- | :--- | :--- |
| **Cat Recommendation AI** | BE ➔ `POST ${AI_RECOMMENDATION_URL}` | `Authorization: Bearer <AI_MODEL_INBOUND_TOKEN>`, `x-ai-webhook-secret` | Mengirim `{ adopter: { adopter_id, pref_ramah, pref_energi, jam_ditinggal, pref_gender, pref_umur, ada_anak, jml_kucing, pengalaman, tipe_hunian, lokasi_pemeliharaan } }`. Fallback otomatis ke scorer lokal `Pencocokan` jika offline/timeout atau `cat_id` tidak cocok DB. |
| **Cat Profile Sync Webhook** | BE ➔ `POST ${AI_CAT_WEBHOOK_URL}` | `Authorization: Bearer <AI_MODEL_INBOUND_TOKEN>`, `x-ai-webhook-secret` | Event `cat.created`, `cat.updated`, `cat.status_changed`, `cat.deleted` (`{ event_id, event, cat_id, cat_code, status, updated_at }`). Non-fatal jika gagal; AI dapat menarik ulang lewat `GET /api/v1/cats/ai-feed`. |
| **Sentiment Analysis AI (Kafe & Ulasan Model)** | BE ➔ `POST ${SENTIMENT_BASE_URL}/predict` (kafe) / `${MODEL_REVIEW_SENTIMENT_BASE_URL}/predict` (ulasan model) | Kafe: `SENTIMENT_API_KEY_HEADER` (default `X-API-Key`); Model: `MODEL_REVIEW_SENTIMENT_API_KEY_HEADER` (default `X-Sentiment-Key`) | Mengirim `{ "text": "<comment>" }`; mendukung respons `{ label, score }` (Indonesia/Inggris) maupun `{ sentiment_label, confidence, sentiment_score, sentiment_score_0_100, needs_review, model_version }`. Fallback berbasis rating (`<=2` Negatif, `3` Netral, `>=4` Positif). |
| **RAG Chatbot Knowledge** | BE ➔ `POST ${RAG_WEBHOOK_URL}` | `Authorization: Bearer <CHATBOT_INBOUND_TOKEN>`, `x-rag-webhook-secret` | Timeout 15s; memicu webhook instan (`knowledge.created`, `knowledge.updated`, `knowledge.deleted`) beserta `source` & `doc_id` (`<source>:<id>`) untuk seluruh 8 sumber (`chatbot_knowledge`, `site_settings`, `menus`, `promos`, `shelters`, `articles`, `faqs`, `cats`). AI menarik dokumen bersih melalui `GET /api/v1/rag/documents`. |

---

## 10. Pengujian & Panduan Postman

### Menjalankan Test Suite (Vitest + Supertest)

```bash
npm test
```

Seluruh **29 suite test (257 tests)** berjalan terisolasi tanpa ketergantungan jaringan ke PostgreSQL, Redis, Cloudinary, atau Hugging Face Spaces.

### Import & Setup Koleksi Postman

Koleksi siap pakai tersedia dalam dua bentuk:
- **File Export v2.1 (Siap Import Langsung)**: [`postman/exports/Bilik_Kucing.postman_collection.json`](postman/exports/Bilik_Kucing.postman_collection.json) (**16 folder | 117 request | 209 example | 22 variable**).
- **Koleksi Lokal YAML (Git-Synced)**: [`postman/collections/Bilik Kucing/`](postman/collections/Bilik%20Kucing/) *(buka folder repository di Postman Desktop untuk sinkronisasi langsung dengan Git)*.

#### Variabel Environment Postman

Buat Environment baru di Postman (misalnya `Bilik Kucing Local`), aktifkan di pojok kanan atas, dan sesuaikan variabel berikut:

| Variable | Type | Nilai Awal | Keterangan |
| :--- | :--- | :--- | :--- |
| `LOCAL_BILIK` | `default` | `http://localhost:5000/` | Base URL server *(akhiri dengan `/`)* |
| `CUKING_TOKEN` | `secret` | *(otomatis)* | Diisi otomatis oleh Post-response script saat login `user` |
| `CUKING_ADMIN` | `secret` | *(otomatis)* | Diisi otomatis oleh Post-response script saat login `admin` |
| `REFRESH_TOKEN` | `secret` | *(otomatis)* | Diisi otomatis dari cookie `refresh_token` |
| `RAG_WEBHOOK_SECRET` | `secret` | *(samakan `.env`)* | Secret header untuk endpoint `/api/v1/rag/documents` |
| `AI_WEBHOOK_SECRET` | `secret` | *(samakan `.env`)* | Secret header untuk `/api/v1/cats/ai-feed` & `/api/v1/adoptions/training-pairs` |
| `ID_*` / `CODE_*` / `SLUG_ARTICLE` | `default` | *(otomatis)* | Terisi otomatis saat membuat/mengambil data di masing-masing folder |

#### Cara Uji Google OAuth (`POST /api/v1/auth/google`) tanpa Frontend

1. Pastikan `https://developers.google.com/oauthplayground` terdaftar pada **Authorized redirect URIs** di Google Cloud Console.
2. Buka [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/), klik ikon **Settings (Gear)**, centang **Use your own OAuth credentials**, lalu isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`.
3. Pilih scope `openid email profile` -> **Authorize APIs** -> login dengan akun Google -> klik **Exchange authorization code for tokens** -> salin `id_token`.
4. Kirim `POST {{LOCAL_BILIK}}api/v1/auth/google` dengan body `{ "id_token": "<id_token>" }`.
