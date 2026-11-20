# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Calon Adopter Kucing & Pengunjung Cat Cafe (`user`)**: Masyarakat umum / pecinta kucing yang mencari informasi kafe (menu, promo, jam buka, artikel edukasi), ingin menemukan kucing yang cocok untuk diadopsi berdasarkan kondisi tempat tinggal & gaya hidup mereka, serta mengajukan dan memantau proses adopsi.
- **Pengelola Bilik Kucing (`admin`)**: Staf dan administrator Bilik Kucing yang mengelola data shelter partner, katalog kucing, menu, promo, artikel, pengaturan situs, serta meninjau pengajuan adopsi dan ulasan pelanggan.

## Product Purpose

Platform digital resmi **Bilik Kucing — Cat Cafe & Eatery** yang menggabungkan pengalaman mengunjungi Cat Cafe dengan proses adopsi kucing dari shelter partner secara terstruktur. Repository `BE` ini berperan sebagai Backend REST API sekaligus penghasil **template email HTML transaksional** (verifikasi email OTP, reset password OTP, dan notifikasi status adopsi).

Keberhasilan produk berarti calon adopter dapat mendaftar, memverifikasi akun, menemukan kecocokan kucing secara akurat, dan menerima komunikasi transaksional yang jelas serta tepercaya.

## Positioning

Integrasi antara **Cat Cafe & Eatery** fisik dengan sistem **adopsi kucing dari shelter partner** yang diperkuat oleh **AI Matchmaking** (pencocokan preferensi calon adopter dengan profil kucing), **AI Chatbot** berbasis knowledge base kafe, serta analisis **sentimen ulasan pelanggan**.

## Operating Context

- **Repository Scope (`BE`)**: Backend REST API (Express.js, PostgreSQL, Knex, Redis, Docker, Cloudinary, Nodemailer). Permukaan UI di repository ini dibatasi khusus pada **template email HTML transaksional** (`src/templates/`), sementara aplikasi web utama dibangun pada repository Frontend terpisah.
- **Autentikasi & Komunikasi**: Registrasi manual (dengan verifikasi OTP 6 digit via email/Redis), Google OAuth (khusus role `user`, auto-verified), admin auto-verified, serta rotasi Refresh Token via `HttpOnly` cookie.
- **Bahasa**: Bahasa Indonesia dengan nada komunikasi yang hangat dan ramah.

## Capabilities and Constraints

- **Sudah Tersedia**:
  - Autentikasi lengkap (register, login, Google OAuth, refresh token rotation + reuse detection, logout blacklist, verifikasi email OTP, forgot/reset password OTP, change password).
  - Manajemen profil & upload avatar via Cloudinary (`PUT /api/v1/users/me`, `PUT /api/v1/users/me/avatar`) dan RBAC admin.
  - Template email HTML OTP (`src/templates/otp-email.html` + `src/templates/otpEmail.template.js`).
- **Belum Final / Menunggu Keputusan Tim**:
  - Skema atribut detail tabel `cats` (dan tabel terkait: `cat_photos`, `adoption_applications`, `user_preferences`, `ai_recommendations`) masih dalam tahap finalisasi bersama tim Data Science & AI Engineer.
  - Modul Cat Cafe & CMS independen (`shelters`, `menus`, `promos`, `articles`, `site_settings`, `feedbacks`) siap dibangun bertahap.
- **Batasan Teknis Email**: HTML email harus kompatibel lintas klien email (Gmail, Apple Mail, Outlook) menggunakan layout tabel + inline CSS dan menyisipkan aset logo via `cid` attachment.

## Brand Commitments

- **Nama Resmi**: Bilik Kucing — Cat Cafe & Eatery.
- **Dokumen Panduan Resmi**: *Design Guideline Bilik Kucing (Digital - 2024)* dari Google Drive tim (mengikat penggunaan logo resmi lengkap beserta logogram, aturan clear space, dan nada komunikasi yang hangat serta ramah).
- **Aset Resmi Terkonfirmasi**: Logo putih resmi di `src/assets/logo-white.png`.

## Evidence on Hand

- Diagram ERD lengkap platform (tabel `users`, `shelters`, `cats`, `cat_photos`, `adoption_applications`, `user_preferences`, `ai_recommendations`, `articles`, `feedbacks`, `promos`, `menus`, `site_settings`).
- Panduan brand resmi *Design Guideline Bilik Kucing (Digital - 2024)* beserta aset logo di Google Drive tim.
- *Belum tersedia / jangan dikarang*: Testimoni pelanggan asli, data kucing produksi final, harga menu final, dan metrik adopsi.

## Product Principles

1. **Kepercayaan & Kejelasan Transaksional**: Setiap komunikasi ke user (terutama OTP keamanan dan status adopsi) harus lugas, mudah dipindai, dan bebas dari ambiguitas.
2. **Kehangatan Khas Cat Cafe**: Nada komunikasi ramah dan bersahabat bagi pecinta kucing, namun tetap serius dan tegas saat menyangkut keamanan akun dan proses adopsi.
3. **Pemisahan Tanggung Jawab yang Tegas**: Repository `BE` fokus pada keandalan API, keamanan sesi, dan kualitas template email transaksional; perubahan skema AI ditunggu hingga kontrak data final.
4. **Kompatibilitas Nyata di Perangkat Pengguna**: Template email harus tetap terbaca sempurna di klien email mobile maupun desktop meskipun gambar eksternal atau custom web font diblokir.

## Accessibility & Inclusion

- Seluruh template email HTML harus memenuhi standar keterbacaan WCAG AA (kontras teks minimal 4.5:1 dan ukuran teks mudah dibaca di layar HiDPI/mobile, minimal 12px untuk label/footer dan 14px untuk isi utama).
