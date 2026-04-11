import { env } from "../../config/env.js";
import type { RetrievalSnapshot } from "../analysis/analysis.types.js";
import { MessageRepository, type RetrievedChunk } from "../messages/message.repository.js";
import { VectorStoreService } from "../../services/vector-store.service.js";
import {
  buildConversationTerms,
  computeTrustBreakdown,
  extractDomainCandidates,
  extractNormalizedPhoneNumbers,
  isExactLookupQuery,
  type RetrievalInput,
  type RetrievalStrategy,
  scoreRetrievedChunk,
} from "./retrieval-strategy.js";

export class SemanticRetrievalStrategy implements RetrievalStrategy {
  readonly name = "semantic" as const;

  constructor(
    private readonly repository: MessageRepository,
    private readonly vectorStore = new VectorStoreService(),
  ) {}

  async retrieve(input: RetrievalInput): Promise<RetrievalSnapshot> {
    if (input.mode === "prompt_only") {
      return {
        searchTerms: [],
        retrievedChunks: [],
        retrievedEvidence: [],
        queryText: input.content,
        topK: 0,
        cacheHit: false,
        strategy: this.name,
      };
    }

    const searchTerms = buildConversationTerms({
      content: input.content,
      activeTopic: input.activeTopic,
      summary: input.conversationSummary,
    });

    const topK = input.topK ?? env.SEMANTIC_TOP_K;
    const queryText = [input.content, input.activeTopic ?? "", input.conversationSummary ?? ""].filter(Boolean).join(" | ");
    const exactPhones = extractNormalizedPhoneNumbers(input.content);
    const exactDomains = extractDomainCandidates(input.content);
    const exactLookup = isExactLookupQuery(input.content);

    if (exactLookup) {
      return {
        searchTerms,
        retrievedChunks: [],
        retrievedEvidence: [],
        queryText,
        topK,
        cacheHit: false,
        strategy: this.name,
      };
    }

    const candidateChunks = await this.repository.listKnowledgeChunksForSemanticSearch({
      activeTopic: input.activeTopic,
      limit: Math.max(topK * 12, 40),
    });

    const results = await this.vectorStore.search(queryText, candidateChunks, topK, env.SEMANTIC_MIN_SCORE);
    const retrievedChunks = results
      .map((item) => item.chunk)
      .filter((chunk) => {
        const searchable = [chunk.content, chunk.document.title, chunk.document.sourceUrl ?? ""].join(" ").toLowerCase();
        const phoneMatch = exactPhones.length === 0 || exactPhones.some((phone) => searchable.includes(phone));
        const domainMatch = exactDomains.length === 0 || exactDomains.some((domain) => searchable.includes(domain));
        return phoneMatch && domainMatch;
      });

    return {
      searchTerms,
      retrievedChunks,
      retrievedEvidence: results.map(({ chunk, score }) => {
        const lexicalScore = scoreRetrievedChunk(chunk, searchTerms);
        const trust = computeTrustBreakdown(chunk, searchTerms, input.activeTopic);
        const rerankScore = Number((score * 0.6 + trust.finalTrustScore * 0.25 + Math.min(1, lexicalScore / 100) * 0.15).toFixed(2));
        return {
          title: chunk.document.title,
          category: chunk.document.category,
          sourceName: chunk.document.sourceName,
          sourceUrl: chunk.document.sourceUrl,
          trustScore: chunk.document.trustScore,
          finalTrustScore: trust.finalTrustScore,
          trustReasons: trust.trustReasons,
          excerpt: chunk.content.slice(0, 220),
          retrievalMethod: this.name,
          lexicalScore,
          semanticScore: score,
          rerankScore,
          matchedTerms: searchTerms,
        };
      }),
      queryText,
      topK,
      cacheHit: false,
      strategy: this.name,
    };
  }
}
