/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const seed = async (knex) => {
  // Deletes ALL existing entries
  await knex('users').del();

  // Inserts seed entries
  await knex('users').insert([
    {
      name: 'John Doe',
      email: 'john.doe@example.com',
      bio: 'Software Engineer & Open Source Enthusiast',
    },
    {
      name: 'Jane Smith',
      email: 'jane.smith@example.com',
      bio: 'Fullstack Developer & Tech Lead',
    },
  ]);
};

