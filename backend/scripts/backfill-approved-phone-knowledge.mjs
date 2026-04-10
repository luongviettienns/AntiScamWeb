import { prisma } from "../src/config/prisma.js";
import { KnowledgeRepository } from "../src/modules/knowledge/knowledge.repository.js";
import { ApprovedPhoneKnowledgeService } from "../src/modules/scam-reports/approved-phone-knowledge.service.js";
import { ScamReportRepository } from "../src/modules/scam-reports/scam-report.repository.js";

async function main() {
  const scamReportRepository = new ScamReportRepository();
  const knowledgeRepository = new KnowledgeRepository();
  const syncService = new ApprovedPhoneKnowledgeService(scamReportRepository, knowledgeRepository);

  const approvedPhones = await prisma.approvedScamPhone.findMany({
    orderBy: { updatedAt: "asc" },
    select: { id: true, normalizedPhone: true },
  });

  console.log(`Found ${approvedPhones.length} approved scam phones to sync.`);

  for (const approvedPhone of approvedPhones) {
    const result = await syncService.syncApprovedPhoneKnowledge(approvedPhone.id);
    console.log(
      `[synced] ${approvedPhone.normalizedPhone} -> ${result.knowledgeDocumentId} (${result.created ? "created" : "updated"}, chunks=${result.chunkCount}, approvedReports=${result.approvedReportCount})`,
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
