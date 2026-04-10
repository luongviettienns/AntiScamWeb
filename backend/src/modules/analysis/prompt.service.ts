import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { MessageRepository } from "../messages/message.repository.js";
import type { ChatRequestMode, RetrievalSnapshot } from "./analysis.types.js";
import { LexicalRetrievalStrategy } from "../retrieval/lexical-retrieval.strategy.js";
import { SemanticRetrievalStrategy } from "../retrieval/semantic-retrieval.strategy.js";
import { HybridRetrievalStrategy } from "../retrieval/hybrid-retrieval.strategy.js";
import type { RetrievalStrategy } from "../retrieval/retrieval-strategy.js";

export class PromptService {
  private readonly strategy: RetrievalStrategy;

  constructor(private readonly repository: MessageRepository) {
    this.strategy = this.createStrategy(repository);
  }

  private createStrategy(repository: MessageRepository): RetrievalStrategy {
    if (env.RETRIEVAL_STRATEGY === "semantic") {
      return new SemanticRetrievalStrategy(repository);
    }

    if (env.RETRIEVAL_STRATEGY === "hybrid") {
      return new HybridRetrievalStrategy(repository);
    }

    return new LexicalRetrievalStrategy(repository);
  }

  async prepareRetrieval(params: {
    conversationId: string;
    messageId: string;
    content: string;
    mode: ChatRequestMode;
    conversationSummary?: string | null;
    activeTopic?: string | null;
  }): Promise<RetrievalSnapshot> {
    const startedAt = Date.now();
    const snapshot = await this.strategy.retrieve({
      content: params.content,
      mode: params.mode,
      conversationSummary: params.conversationSummary,
      activeTopic: params.activeTopic,
    });

    logger.info(
      {
        conversationId: params.conversationId,
        messageId: params.messageId,
        mode: params.mode,
        retrievalStrategy: snapshot.strategy ?? this.strategy.name,
        retrievalLatencyMs: Date.now() - startedAt,
        searchTerms: snapshot.searchTerms,
        retrievedCount: snapshot.retrievedEvidence.length,
        topEvidence: snapshot.retrievedEvidence.slice(0, 3).map((item, index) => ({
          rank: index + 1,
          title: item.title,
          category: item.category,
          retrievalMethod: item.retrievalMethod,
          lexicalScore: item.lexicalScore,
          semanticScore: item.semanticScore,
          rerankScore: item.rerankScore,
          finalTrustScore: item.finalTrustScore,
        })),
      },
      "Prompt retrieval prepared",
    );

    if (env.ENABLE_RETRIEVAL_LOGS && snapshot.retrievedChunks.length > 0) {
      void this.repository.createRetrievalLog({
        conversationId: params.conversationId,
        messageId: params.messageId,
        queryText: snapshot.queryText,
        topK: snapshot.topK,
        filters: {
          mode: params.mode,
          language: "vi",
          terms: snapshot.searchTerms,
          strategy: snapshot.strategy ?? this.strategy.name,
          cacheHit: snapshot.cacheHit,
        },
        results: snapshot.retrievedEvidence.map((item, index) => ({
          rank: index + 1,
          title: item.title,
          category: item.category,
          sourceUrl: item.sourceUrl,
          trustScore: item.trustScore,
          finalTrustScore: item.finalTrustScore,
          retrievalMethod: item.retrievalMethod,
          lexicalScore: item.lexicalScore,
          semanticScore: item.semanticScore,
          rerankScore: item.rerankScore,
          excerpt: item.excerpt.slice(0, 180),
        })),
      });
    }

    return snapshot;
  }
}
