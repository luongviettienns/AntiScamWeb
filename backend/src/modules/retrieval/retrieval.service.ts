import { RetrievalRepository } from "./retrieval.repository.js";
import { buildTermsFromText, toSearchResultItems } from "./retrieval-strategy.js";

export class RetrievalService {
  constructor(private readonly repository: RetrievalRepository) {}

  async search(payload: {
    query: string;
    topK: number;
    filters?: {
      sourceTypes?: Array<"OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ">;
      categories?: string[];
    };
  }) {
    const terms = buildTermsFromText(payload.query);
    if (terms.length === 0) {
      return [];
    }

    const chunks = await this.repository.searchKnowledge({
      terms,
      topK: payload.topK,
      sourceTypes: payload.filters?.sourceTypes,
      categories: payload.filters?.categories,
    });

    const results = toSearchResultItems(
      chunks.map((chunk) => ({
        id: chunk.id,
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        metadata: chunk.metadata,
        document: {
          id: chunk.document.id,
          title: chunk.document.title,
          category: chunk.document.category,
          sourceType: chunk.document.sourceType,
          sourceName: chunk.document.sourceName,
          sourceUrl: chunk.document.sourceUrl,
          trustScore: Number(chunk.document.trustScore),
          publishedAt: chunk.document.publishedAt,
          language: chunk.document.language,
        },
      })),
      terms,
      payload.topK,
      payload.filters?.categories?.[0] ?? null,
    );

    await this.repository.createLog({
      queryText: payload.query,
      topK: payload.topK,
      filters: payload.filters ?? {},
      results,
    });

    return results;
  }
}
