/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  if (!(await knex('menus').select('id').first())) {
    await knex('menus').insert([
    {
      name: 'Catpuccino Latte',
      category: 'Minuman',
      description: 'Espresso lembut dengan steamed milk dan foam latte art berbentuk wajah kucing.',
      image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1534778101976-62847782c213',
      ]),
      price: 28000,
      is_available: true,
    },
    {
      name: 'Matcha Whisker Frappe',
      category: 'Minuman',
      description: 'Minuman matcha premium dingin dengan whipped cream lembut.',
      image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1515823064-d6e0c04616a7',
      ]),
      price: 32000,
      is_available: true,
    },
    {
      name: 'Croissant Tuna Melt',
      category: 'Makanan',
      description: 'Croissant butter hangat dengan isian tuna mayo dan keju mozzarella leleh.',
      image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1555507036-ab1f4038808a',
      ]),
      price: 35000,
      is_available: true,
    },
    {
      name: 'Paket Bermain Catroom (1 Jam + Minuman)',
      category: 'Paket Catroom',
      description: 'Tiket masuk interaksi dengan anabul di Catroom selama 60 menit termasuk 1 minuman pilihan.',
      image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba',
      ]),
      price: 55000,
      is_available: true,
    },
    ]);
  }

  if (!(await knex('promos').select('id').first())) {
    await knex('promos').insert([
    {
      title: 'Diskon 20% Weekday Catroom Pass',
      description:
        'Nikmati potongan 20% untuk Paket Catroom setiap hari Selasa - Kamis pukul 10.00 - 15.00 WIB.',
      image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1573865526739-10659fec78a5',
      ]),
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      is_active: true,
    },
    ]);
  }

  if (!(await knex('articles').select('id').first())) {
    await knex('articles').insert([
    {
      title: 'Panduan Persiapan Rumah Sebelum Mengadopsi Kucing Pertama',
      slug: 'panduan-persiapan-rumah-sebelum-mengadopsi-kucing-pertama',
      category: 'Edukasi',
      image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1513360382564-850120167926',
      ]),
      excerpt:
        'Hal-hal penting yang perlu kamu siapkan di rumah agar kucing adopsi barumu merasa aman dan nyaman sejak hari pertama.',
      content:
        '<p>Mengadopsi kucing adalah komitmen jangka panjang yang penuh kebahagiaan. Sebelum membawa anabul pulang dari Bilik Kucing, pastikan kamu telah menyiapkan litter box, makanan berkualitas, tempat tidur yang tenang, serta mengamankan ventilasi dan balkon rumah.</p>',
      status: 'Published',
      meta_title: 'Panduan Persiapan Rumah Sebelum Mengadopsi Kucing Pertama | Bilik Kucing',
      meta_description:
        'Tips lengkap menyiapkan rumah dan perlengkapan dasar sebelum mengadopsi kucing dari Bilik Kucing Cat Cafe.',
      focus_keyword: 'persiapan adopsi kucing',
      tags: JSON.stringify(['adopsi kucing', 'persiapan rumah', 'edukasi']),
      is_noindex: false,
      published_at: knex.fn.now(),
    },
    ]);
  }

  if (!(await knex('site_settings').select('id').first())) {
    await knex('site_settings').insert([
    {
      cafe_name: 'Bilik Kucing — Cat Cafe & Eatery',
      tagline: 'Tempat Nongkrong Hangat, Bermain Bersama Anabul, & Rumah Awal Adopsi Kucing Impianmu',
      hero_image_urls: JSON.stringify([
        'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba',
      ]),
      address: 'Depok, Jawa Barat, Indonesia',
      google_maps_url: 'https://maps.google.com',
      opening_hours: 'Selasa - Minggu: 10.00 - 21.00 WIB (Senin Tutup untuk Sterilisasi Area)',
      whatsapp_number: '6281234567890',
      email_contact: 'halo@bilikkucing.com',
      instagram_handle: '@bilikkucing.catcafe',
      cat_area_rules: JSON.stringify([
        {
          title: 'Wajib Melepas Alas Kaki & Memakai Kaos Kaki',
          description:
            'Lepas sepatu atau sandal sebelum masuk Catroom. Kaos kaki dan sandal khusus tersedia di area masuk.',
        },
        {
          title: 'Cuci Tangan Sebelum & Sesudah Bermain',
          description:
            'Gunakan sabun cuci tangan atau hand sanitizer yang disediakan demi kesehatan pengunjung dan anabul.',
        },
        {
          title: 'Dilarang Menggunakan Flash Kamera',
          description:
            'Silakan berfoto bersama kucing tanpa lampu kilat (flash) agar tidak membuat kucing kaget atau stres.',
        },
        {
          title: 'Dilarang Menggendong Paksa atau Membangunkan Kucing',
          description:
            'Biarkan kucing mendekat dengan nyaman dan jangan mengganggu kucing yang sedang tidur atau makan.',
        },
        {
          title: 'Dilarang Memberi Makanan Manusia',
          description:
            'Jangan memberikan makanan atau minuman kafe kepada kucing. Gunakan hanya snack kucing resmi dari staf.',
        },
      ]),
      chatbot_knowledge_base:
        'Bilik Kucing adalah Cat Cafe & Eatery sekaligus pusat adopsi kucing rescue bekerja sama dengan mitra shelter. Pengunjung dapat menikmati makanan/minuman, bermain di Catroom, atau mencari kecocokan adopsi kucing menggunakan sistem rekomendasi AI kami.',
      default_meta_title: 'Bilik Kucing — Cat Cafe & Eatery | Adopsi Kucing & Kafe Kucing',
      default_meta_description:
        'Kunjungi Bilik Kucing Cat Cafe & Eatery untuk bersantai bersama kucing-kucing lucu atau temukan kucing adopsi yang paling cocok dengan gaya hidupmu.',
    },
    ]);
  }
};
