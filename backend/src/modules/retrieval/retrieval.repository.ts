import { prisma } from "../../config/prisma.js";

export class RetrievalRepository {
  async searchKnowledge(params: {
    terms: string[];
    topK: number;
    sourceTypes?: Array<"OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ">;
    categories?: string[];
  }) {
    return prisma.knowledgeChunk.findMany({
      where: {
        document: {
          status: "ACTIVE",
          ...(params.sourceTypes && params.sourceTypes.length > 0 ? { sourceType: { in: params.sourceTypes } } : {}),
          ...(params.categories && params.categories.length > 0 ? { category: { in: params.categories } } : {}),
        },
        OR: params.terms.map((term) => ({
          content: {
            contains: term,
          },
        })),
      },
      include: {
        document: true,
      },
      take: Math.max(params.topK * 3, 10),
    });
  }

  async createLog(params: {
    queryText: string;
    topK: number;
    filters: object;
    results: object[];
  }) {
    return prisma.retrievalLog.create({
      data: {
        queryText: params.queryText,
        topK: params.topK,
        filters: params.filters,
        results: params.results,
      },
    });
  }
}
