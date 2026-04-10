import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { MessageRepository } from "../messages/message.repository.js";
import { RetrievalRepository } from "./retrieval.repository.js";
import { LexicalRetrievalStrategy } from "./lexical-retrieval.strategy.js";
import { SemanticRetrievalStrategy } from "./semantic-retrieval.strategy.js";
import { HybridRetrievalStrategy } from "./hybrid-retrieval.strategy.js";
import type { RetrievalStrategy } from "./retrieval-strategy.js";

export class RetrievalService {
  constructor(
    private readonly repository: RetrievalRepository,
    private readonly messageRepository = new MessageRepository(),
  ) {}

  private createStrategy(kind?: "lexical" | "semantic" | "hybrid"): RetrievalStrategy {
    const selected = kind ?? env.RETRIEVAL_STRATEGY;

    if (selected === "semantic") {
      return new SemanticRetrievalStrategy(this.messageRepository);
    }

    if (selected === "hybrid") {
      return new HybridRetrievalStrategy(this.messageRepository);
    }

    return new LexicalRetrievalStrategy(this.messageRepository);
  }

  async search(payload: {
    query: string;
    topK: number;
    strategy?: "lexical" | "semantic" | "hybrid";
    filters?: {
      sourceTypes?: Array<"OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ">;
      categories?: string[];
    };
  }) {
    const strategy = this.createStrategy(payload.strategy);
    const startedAt = Date.now();
    const snapshot = await strategy.retrieve({
      content: payload.query,
      mode: "rag",
      topK: payload.topK,
      conversationSummary: payload.filters?.categories?.[0] ?? null,
      activeTopic: payload.filters?.categories?.[0] ?? null,
    });

    const results = snapshot.retrievedEvidence.map((item, index) => ({
      documentId: snapshot.retrievedChunks[index]?.document.id ?? `virtual-doc-${index}`,
      chunkId: snapshot.retrievedChunks[index]?.id ?? `virtual-chunk-${index}`,
      title: item.title,
      semanticScore: item.semanticScore ?? 0,
      finalScore: item.rerankScore ?? item.finalTrustScore ?? item.trustScore ?? 0,
      snippet: item.excerpt,
      sourceType: snapshot.retrievedChunks[index]?.document.sourceType ?? "INTERNAL",
      trustScore: item.trustScore ?? 0,
      sourceTrustScore: item.trustScore ?? 0,
      freshnessScore: 0.6,
      matchScore: Math.min(1, (item.lexicalScore ?? 0) / 100),
      contextFitScore: item.category === (payload.filters?.categories?.[0] ?? item.category) ? 1 : 0.65,
      finalTrustScore: item.finalTrustScore ?? item.trustScore ?? 0,
      trustReasons: item.trustReasons ?? [],
      retrievalMethod: item.retrievalMethod ?? snapshot.strategy ?? strategy.name,
      matchedTerms: item.matchedTerms ?? snapshot.searchTerms,
    }));

    logger.info(
      {
        queryText: payload.query,
        requestedStrategy: payload.strategy ?? null,
        effectiveStrategy: snapshot.strategy ?? strategy.name,
        retrievalLatencyMs: Date.now() - startedAt,
        topK: payload.topK,
        resultCount: results.length,
        categories: payload.filters?.categories ?? [],
        sourceTypes: payload.filters?.sourceTypes ?? [],
        topResults: results.slice(0, 3).map((item, index) => ({
          rank: index + 1,
          title: item.title,
          retrievalMethod: item.retrievalMethod,
          finalScore: item.finalScore,
          semanticScore: item.semanticScore,
          matchScore: item.matchScore,
          finalTrustScore: item.finalTrustScore,
        })),
      },
      "Retrieval API search completed",
    );

    await this.repository.createLog({
      queryText: payload.query,
      topK: payload.topK,
      filters: {
        ...(payload.filters ?? {}),
        strategy: snapshot.strategy ?? strategy.name,
      },
      results,
    });

    return results;
  }
}
