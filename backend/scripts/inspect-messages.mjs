import "dotenv/config";
import * as mariadb from "mariadb";

async function main() {
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  const conversationId = process.argv[2];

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
    const messages = await connection.query(
      "SELECT id, conversation_id, sender_type, message_order, content, created_at FROM messages WHERE conversation_id = ? ORDER BY message_order ASC",
      [conversationId],
    );
    const analyses = await connection.query(
      "SELECT id, conversation_id, user_message_id, assistant_message_id, risk_level, risk_score, created_at FROM analysis_results WHERE conversation_id = ? ORDER BY created_at ASC",
      [conversationId],
    );

    console.log(JSON.stringify({ messages, analyses }, null, 2));
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
