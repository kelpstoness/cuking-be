/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  if (await knex('faqs').select('id').first()) return;

  await knex('faqs').insert([
    {
      question: 'Di mana lokasi dan kapan jam operasional Bilik Kucing?',
      answer:
        'Bilik Kucing berlokasi di Depok, Jawa Barat. Jam operasional kami umumnya Selasa–Minggu pukul 10.00–21.00 WIB dan tutup setiap hari Senin untuk sterilisasi area serta istirahat kucing.',
      category: 'Umum',
      display_order: 1,
      is_active: true,
    },
    {
      question: 'Bagaimana alur adopsi kucing di Bilik Kucing?',
      answer:
        'Calon adopter mengisi kuesioner preferensi gaya hidup (Step 1) untuk melihat rekomendasi AI, lalu memilih kucing dan mengirim formulir komitmen adopsi (Step 2). Setelah itu tim kami akan menghubungi via WhatsApp untuk menjadwalkan wawancara sebelum persetujuan akhir.',
      category: 'Adopsi',
      display_order: 2,
      is_active: true,
    },
    {
      question: 'Apakah saya harus reservasi meja terlebih dahulu sebelum datang?',
      answer:
        'Reservasi sangat disarankan terutama di akhir pekan atau jika ingin masuk ke area Catroom agar slot kunjungan terjamin. Kamu bisa memesan meja langsung melalui form reservasi tanpa harus login.',
      category: 'Kafe & Reservasi',
      display_order: 3,
      is_active: true,
    },
    {
      question: 'Apa saja aturan yang perlu dipatuhi saat masuk ke Catroom?',
      answer:
        'Pengunjung wajib melepas alas kaki atau memakai sandal khusus, mencuci tangan/menggunakan hand sanitizer sebelum berinteraksi, tidak menggendong kucing secara paksa, tidak memberi makanan manusia ke kucing, serta memotret tanpa lampu flash.',
      category: 'Catroom',
      display_order: 4,
      is_active: true,
    },
  ]);
};
