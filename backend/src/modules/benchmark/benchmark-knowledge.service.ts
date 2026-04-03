import benchmarkKnowledge from "./datasets/benchmark-knowledge.json" with { type: "json" };
import { KnowledgeRepository } from "../knowledge/knowledge.repository.js";
import { KnowledgeService } from "../knowledge/knowledge.service.js";

type BenchmarkKnowledgeFixture = {
  title: string;
  sourceType: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
  sourceName?: string | null;
  sourceUrl?: string | null;
  category: string;
  content: string;
  trustScore: number;
  language: string;
  verificationStatus?: "UNVERIFIED" | "PARTIALLY_VERIFIED" | "VERIFIED";
  editorNote?: string | null;
};

export class BenchmarkKnowledgeService {
  constructor(
    private readonly repository: KnowledgeRepository = new KnowledgeRepository(),
    private readonly knowledgeService: KnowledgeService = new KnowledgeService(new KnowledgeRepository()),
  ) {}

  async ensureFixtures() {
    const fixtures = benchmarkKnowledge as BenchmarkKnowledgeFixture[];
    const createdIds: string[] = [];

    for (const fixture of fixtures) {
      const existing = await this.repository.list({
        limit: 100,
        status: "ACTIVE",
      });

      const found = existing.find((item) => item.title === fixture.title);
      if (found) {
        createdIds.push(found.id);
        continue;
      }

      const created = await this.knowledgeService.create({
        title: fixture.title,
        sourceType: fixture.sourceType,
        sourceName: fixture.sourceName,
        sourceUrl: fixture.sourceUrl,
        category: fixture.category,
        content: fixture.content,
        trustScore: fixture.trustScore,
        language: fixture.language,
        verificationStatus: fixture.verificationStatus,
        editorNote: fixture.editorNote,
      });

      createdIds.push(created.id);
    }

    return createdIds;
  }
}
