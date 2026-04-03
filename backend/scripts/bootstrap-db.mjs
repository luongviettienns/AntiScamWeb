import "dotenv/config";
import fs from "node:fs/promises";
import * as mariadb from "mariadb";

async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  const sql = await fs.readFile(new URL("../prisma/mysql-bootstrap.sql", import.meta.url), "utf8");

  const connection = await mariadb.createConnection({
    host: databaseUrl.hostname,
    port: Number(databaseUrl.port || 3306),
    user: decodeURIComponent(databaseUrl.username),
    password: decodeURIComponent(databaseUrl.password),
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true",
    ssl: process.env.DB_SSL === "true" ? {} : false,
    multipleStatements: true,
  });

  try {
    await connection.query(sql);
    console.log("Database bootstrap completed.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
