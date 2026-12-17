/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  if (!(await knex('reservations').select('id').first())) {
    await knex('reservations').insert([
    {
      reservation_code: 'RSV-2026-0001',
      user_id: null,
      customer_name: 'Nadia Putri',
      whatsapp_number: '6281299887766',
      customer_email: 'nadia.putri@example.com',
      reservation_date: '2026-12-01',
      reservation_time: '14:00 WIB',
      guest_count: 3,
      table_area: 'Catroom Area',
      special_requests: 'Mohon dekat area kucing yang ramah',
      status: 'Menunggu Konfirmasi',
    },
    {
      reservation_code: 'RSV-2026-0002',
      user_id: null,
      customer_name: 'Bima Pratama',
      whatsapp_number: '6281355443322',
      customer_email: null,
      reservation_date: '2026-12-02',
      reservation_time: '16:30 WIB',
      guest_count: 2,
      table_area: 'Indoor',
      special_requests: null,
      status: 'Dikonfirmasi',
      table_number: 'Meja 04',
      admin_notes: 'Sudah dikonfirmasi via WhatsApp',
      confirmed_at: knex.fn.now(),
    },
    ]);
  }

  if (!(await knex('feedbacks').select('id').first())) {
    await knex('feedbacks').insert([
    {
      user_id: null,
      customer_name: 'Rina Wijaya',
      rating: 5,
      comment:
        'Tempatnya bersih banget, nggak bau sama sekali! Kucing-kucingnya gemuk, sehat, dan manja. Catpuccino-nya juga enak.',
      sentiment_label: 'Positif',
      sentiment_confidence: 0.965,
      is_wa_notified: false,
      is_simulated: true,
    },
    {
      user_id: null,
      customer_name: 'Andi Saputra',
      rating: 4,
      comment:
        'Suasananya cozy buat nongkrong sore, staf ramah dan informatif soal proses adopsi kucing.',
      sentiment_label: 'Positif',
      sentiment_confidence: 0.912,
      is_wa_notified: false,
      is_simulated: true,
    },
    {
      user_id: null,
      customer_name: 'Dina Kusuma',
      rating: 2,
      comment:
        'Pas weekend antreannya cukup lama dan pesanan minumannya datang agak telat, semoga pelayanannya bisa lebih cepat lagi.',
      sentiment_label: 'Negatif',
      sentiment_confidence: 0.884,
      is_wa_notified: true,
      is_simulated: true,
    },
    ]);
  }
};
