import fs from "node:fs/promises";
import * as mariadb from "mariadb";

const TEST_DATABASE_URL = "mysql://root:123456@localhost:3306/antiscamdb_test";

function parseDatabaseUrl() {
  return new URL(TEST_DATABASE_URL);
}

export async function resetTestDatabase() {
  const databaseUrl = parseDatabaseUrl();
  const sqlTemplate = await fs.readFile(new URL("../../prisma/mysql-bootstrap.sql", import.meta.url), "utf8");
  const schemaSql = sqlTemplate.replace(/CREATE DATABASE IF NOT EXISTS[\s\S]*?USE antiscamdb;\s*/i, "");

  const adminConnection = await mariadb.createConnection({
    host: databaseUrl.hostname,
    port: Number(databaseUrl.port || 3306),
    user: decodeURIComponent(databaseUrl.username),
    password: decodeURIComponent(databaseUrl.password),
    allowPublicKeyRetrieval: true,
    ssl: false,
    multipleStatements: true,
  });

  try {
    const databaseName = databaseUrl.pathname.replace(/^\//, "");
    await adminConnection.query(`DROP DATABASE IF EXISTS \`${databaseName}\`;`);
    await adminConnection.query(
      `CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    );
  } finally {
    await adminConnection.end();
  }

  const schemaConnection = await mariadb.createConnection({
    host: databaseUrl.hostname,
    port: Number(databaseUrl.port || 3306),
    user: decodeURIComponent(databaseUrl.username),
    password: decodeURIComponent(databaseUrl.password),
    database: databaseUrl.pathname.replace(/^\//, ""),
    allowPublicKeyRetrieval: true,
    ssl: false,
    multipleStatements: true,
  });

  try {
    await schemaConnection.query(schemaSql);
  } finally {
    await schemaConnection.end();
  }
}
