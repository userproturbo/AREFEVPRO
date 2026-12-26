import { defineConfig } from 'prisma/config';

// Generation does not connect to a database. Migration receives the URL only from the launcher.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL || 'postgresql://unused@127.0.0.1:1/unused' },
});
