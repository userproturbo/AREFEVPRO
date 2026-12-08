import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

export function createDatabase(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw new Error("DATABASE_URL is required to connect to PostgreSQL.");

  const url = new URL(databaseUrl);
  const schema = url.searchParams.get("schema") ?? "public";
  const adapter = new PrismaPg({
    connectionString: databaseUrl,
    max: 4,
    connectionTimeoutMillis: 5_000,
  }, { schema });

  return new PrismaClient({ adapter });
}

const globalDatabase = globalThis as typeof globalThis & { arefevproDatabase?: PrismaClient };
let database: PrismaClient | undefined;

export function getDatabase() {
  database ??= globalDatabase.arefevproDatabase ?? createDatabase();
  if (process.env.NODE_ENV !== "production") globalDatabase.arefevproDatabase = database;
  return database;
}
