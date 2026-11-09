import bcrypt from 'bcryptjs';

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  // Deletes ALL existing entries
  await knex('users').del();

  const defaultPassword = await bcrypt.hash('password123', 10);

  // Inserts seed entries
  await knex('users').insert([
    {
      name: 'Admin User',
      email: 'admin@example.com',
      password: defaultPassword,
      role: 'admin',
      bio: 'System Administrator',
    },
    {
      name: 'John Doe',
      email: 'john.doe@example.com',
      password: defaultPassword,
      role: 'user',
      bio: 'Software Engineer & Open Source Enthusiast',
    },
    {
      name: 'Jane Smith',
      email: 'jane.smith@example.com',
      password: defaultPassword,
      role: 'user',
      bio: 'Fullstack Developer & Tech Lead',
    },
  ]);
};
