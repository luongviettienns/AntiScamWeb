import prismaClientPackage from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { env } from "./env.js";

const { PrismaClient } = prismaClientPackage;
type PrismaClientInstance = InstanceType<typeof PrismaClient>;

function createAdapter() {
  const databaseUrl = new URL(env.DATABASE_URL);

  return new PrismaMariaDb(
    {
      host: databaseUrl.hostname,
      port: Number(databaseUrl.port || 3306),
      user: decodeURIComponent(databaseUrl.username),
      password: decodeURIComponent(databaseUrl.password),
      database: databaseUrl.pathname.replace(/^\//, ""),
      connectionLimit: 5,
      allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL,
      ssl: env.DB_SSL ? {} : false,
    },
  );
}

declare global {
  // eslint-disable-next-line no-var
  var __prisma__: PrismaClientInstance | undefined;
}

export const prisma =
  globalThis.__prisma__ ??
  new PrismaClient({
    adapter: createAdapter(),
    log: ["error", "warn"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__prisma__ = prisma;
}
