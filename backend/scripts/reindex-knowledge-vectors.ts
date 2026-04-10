import { KnowledgeRepository } from "../src/modules/knowledge/knowledge.repository.js";
import { KnowledgeService } from "../src/modules/knowledge/knowledge.service.js";

const repository = new KnowledgeRepository();
const service = new KnowledgeService(repository);

async function main() {
  const list = await repository.list({ limit: 500, status: "ACTIVE" });
  const items = list.slice(0, 500);
  for (const document of items) {
    const result = await service.reindex(document.id);
    console.log(JSON.stringify(result));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
