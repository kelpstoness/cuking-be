/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  if (await knex('chatbot_knowledge').select('id').first()) return;

  await knex('chatbot_knowledge').insert([
    {
      title: 'Peraturan Masuk Catroom Bilik Kucing',
      category: 'Aturan Kafe',
      content:
        'Pengunjung yang masuk ke area Catroom Bilik Kucing wajib melepas alas kaki (tersedia kaus kaki/sandal khusus), mencuci tangan atau menggunakan hand sanitizer, dilarang menggunakan flash kamera saat memotret kucing, dilarang menggendong kucing secara paksa atau membangunkan kucing yang sedang tidur, serta dilarang memberi makanan manusia kepada kucing.',
      tags: JSON.stringify(['catroom', 'aturan', 'pengunjung', 'anak-anak']),
      source_type: 'manual',
      source_filename: null,
      is_active: true,
    },
    {
      title: 'Alur & Syarat Adopsi Kucing di Bilik Kucing',
      category: 'Panduan Adopsi',
      content:
        'Calon adopter wajib login dan mengisi kuesioner preferensi (Step 1) untuk melihat rekomendasi kucing yang paling cocok dari sistem AI. Jika serius ingin mengadopsi, calon adopter melanjutkan ke Step 2 (komitmen finansial medis, status steril kucing lama, pekerjaan, alasan adopsi, kesiapan, serta usulan tanggal wawancara offline). Setelah tiket adopsi terbentuk, calon adopter mengonfirmasi jadwal wawancara offline bersama Kak Meydi/Admin melalui WhatsApp.',
      tags: JSON.stringify(['adopsi', 'syarat', 'wawancara', 'kak meydi']),
      source_type: 'manual',
      source_filename: null,
      is_active: true,
    },
  ]);
};
