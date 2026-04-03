import "dotenv/config";
import * as mariadb from "mariadb";

async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");

  const connection = await mariadb.createConnection({
    host: databaseUrl.hostname,
    port: Number(databaseUrl.port || 3306),
    user: decodeURIComponent(databaseUrl.username),
    password: decodeURIComponent(databaseUrl.password),
    database: databaseUrl.pathname.replace(/^\//, ""),
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true",
    ssl: process.env.DB_SSL === "true" ? {} : false,
  });

  try {
    const rows = await connection.query(
      "SELECT id, user_id, title, deleted_at, created_at, updated_at FROM conversations ORDER BY created_at DESC LIMIT 10",
    );
    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
