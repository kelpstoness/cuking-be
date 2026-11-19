import bcrypt from 'bcryptjs';

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  // Deletes ALL existing entries
  await knex('users').del();

  const defaultPasswordHash = await bcrypt.hash('password123', 10);

  // Inserts seed entries matching the Cat Cafe / Adoption ERD
  await knex('users').insert([
    {
      full_name: 'Admin Cat Cafe',
      email: 'admin@catcafe.com',
      password_hash: defaultPasswordHash,
      role: 'admin',
      whatsapp_number: '081234567890',
      city_or_address: 'Jakarta Selatan',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
      is_email_verified: true,
      is_simulated: false,
    },
    {
      full_name: 'John Doe',
      email: 'john.doe@example.com',
      password_hash: defaultPasswordHash,
      role: 'user',
      whatsapp_number: '081298765432',
      city_or_address: 'Bandung',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d',
      is_email_verified: true,
      is_simulated: false,
    },
    {
      full_name: 'Jane Adopter',
      email: 'jane@example.com',
      password_hash: defaultPasswordHash,
      role: 'user',
      whatsapp_number: '081311223344',
      city_or_address: 'Surabaya',
      avatar_url: null,
      is_email_verified: false,
      is_simulated: false,
    },
  ]);
};
