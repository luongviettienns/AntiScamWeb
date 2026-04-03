import { env } from "../../config/env.js";
import { MessageRepository } from "../messages/message.repository.js";
import type { ChatRequestMode, RetrievalSnapshot } from "./analysis.types.js";
import { LexicalRetrievalStrategy } from "../retrieval/lexical-retrieval.strategy.js";
import type { RetrievalStrategy } from "../retrieval/retrieval-strategy.js";

export class PromptService {
  private readonly strategy: RetrievalStrategy;

  constructor(private readonly repository: MessageRepository) {
    this.strategy = new LexicalRetrievalStrategy(repository);
  }

  async prepareRetrieval(params: {
    conversationId: string;
    messageId: string;
    content: string;
    mode: ChatRequestMode;
    conversationSummary?: string | null;
    activeTopic?: string | null;
  }): Promise<RetrievalSnapshot> {
    const snapshot = await this.strategy.retrieve({
      content: params.content,
      mode: params.mode,
      conversationSummary: params.conversationSummary,
      activeTopic: params.activeTopic,
    });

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
          strategy: this.strategy.name,
          cacheHit: snapshot.cacheHit,
        },
        results: snapshot.retrievedChunks.map((chunk) => ({
          chunkId: chunk.id,
          title: chunk.document.title,
          category: chunk.document.category,
          sourceUrl: chunk.document.sourceUrl,
          trustScore: chunk.document.trustScore,
          excerpt: chunk.content.slice(0, 180),
        })),
      });
    }

    return snapshot;
  }
}
