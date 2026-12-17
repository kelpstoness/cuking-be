/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  if (await knex('shelters').select('id').first()) return;

  await knex('shelters').insert([
    {
      name: 'Rumah Singgah Kucing Bandung',
      story:
        'Didirikan sejak 2019, Rumah Singgah Kucing Bandung merawat lebih dari 80 kucing jalanan yang diselamatkan dari kondisi terlantar dan memberikan perawatan medis lengkap sebelum siap diadopsi.',
      photo_url: 'https://images.unsplash.com/photo-1548802673-380ab8ebc7b7',
      photo_urls: JSON.stringify(['https://images.unsplash.com/photo-1548802673-380ab8ebc7b7']),
      contact_info: '0812-2233-4455 / @rumahsinggahkucing.bdg',
      is_active: true,
    },
    {
      name: 'PawFriends Rescue Jakarta',
      story:
        'Komunitas penyelamat kucing domestik dan ras campuran di Jakarta Selatan yang fokus pada sterilisasi, vaksinasi, dan program adopsi bertanggung jawab bersama Bilik Kucing.',
      photo_url: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba',
      photo_urls: JSON.stringify(['https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba']),
      contact_info: '0813-8899-7766 / @pawfriends.jkt',
      is_active: true,
    },
  ]);
};
