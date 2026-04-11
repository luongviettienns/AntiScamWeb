import { MessageRepository } from "../messages/message.repository.js";
import type { ChatRequestMode, RetrievalSnapshot } from "../analysis/analysis.types.js";
import {
  buildConversationTerms,
  computeTrustBreakdown,
  extractDomainCandidates,
  extractNormalizedPhoneNumbers,
  isExactLookupQuery,
  type RetrievalInput,
  type RetrievalLogWriter,
  type RetrievalStrategy,
  scoreRetrievedChunk,
  toRetrievedEvidence,
} from "./retrieval-strategy.js";

const retrievalCache = new Map<
  string,
  {
    expiresAt: number;
    snapshot: RetrievalSnapshot;
  }
>();
const RETRIEVAL_CACHE_TTL_MS = 60_000;

function buildRetrievalCacheKey(mode: ChatRequestMode, searchTerms: string[], activeTopic?: string | null) {
  return `${mode}|${activeTopic ?? ""}|${searchTerms.join(",")}`;
}

function getCachedSnapshot(key: string) {
  const cached = retrievalCache.get(key);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt < Date.now()) {
    retrievalCache.delete(key);
    return null;
  }

  return cached.snapshot;
}

function setCachedSnapshot(key: string, snapshot: RetrievalSnapshot) {
  retrievalCache.set(key, {
    expiresAt: Date.now() + RETRIEVAL_CACHE_TTL_MS,
    snapshot,
  });
}

export class LexicalRetrievalStrategy implements RetrievalStrategy {
  readonly name = "lexical";

  constructor(
    private readonly repository: MessageRepository,
    private readonly logWriter?: RetrievalLogWriter,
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

    if (searchTerms.length === 0) {
      return {
        searchTerms,
        retrievedChunks: [],
        retrievedEvidence: [],
        queryText: input.content,
        topK: 0,
        cacheHit: false,
        strategy: this.name,
      };
    }

    const topK = input.topK ?? (input.mode === "rag_context" ? 3 : 2);
    const queryText = [input.content, input.activeTopic ?? "", input.conversationSummary ?? ""].filter(Boolean).join(" | ");
    const cacheKey = buildRetrievalCacheKey(input.mode, searchTerms, input.activeTopic);
    const cachedSnapshot = getCachedSnapshot(cacheKey);

    if (cachedSnapshot) {
      return {
        ...cachedSnapshot,
        cacheHit: true,
      };
    }

    const rawChunks = await this.repository.searchKnowledgeChunks(searchTerms, topK);
    const exactPhones = extractNormalizedPhoneNumbers(input.content);
    const exactDomains = extractDomainCandidates(input.content);
    const exactLookup = isExactLookupQuery(input.content);
    const exactFilteredChunks = exactLookup
      ? rawChunks.filter((chunk) => {
          const searchable = [
            chunk.content,
            chunk.document.title,
            chunk.document.sourceName ?? "",
            chunk.document.sourceUrl ?? "",
            chunk.document.category,
          ].join(" ").toLowerCase();

          const phoneMatch = exactPhones.length === 0 || exactPhones.some((phone) => searchable.includes(phone));
          const domainMatch = exactDomains.length === 0 || exactDomains.some((domain) => searchable.includes(domain));
          return phoneMatch && domainMatch;
        })
      : rawChunks;
    const chunksToRank = exactFilteredChunks.length > 0 ? exactFilteredChunks : rawChunks;
    const retrievedChunks = chunksToRank.sort(
      (left, right) => scoreRetrievedChunk(right, searchTerms) - scoreRetrievedChunk(left, searchTerms),
    );

    const snapshot: RetrievalSnapshot = {
      searchTerms,
      retrievedChunks,
      retrievedEvidence: retrievedChunks.map((chunk) => {
        const trust = computeTrustBreakdown(chunk, searchTerms, input.activeTopic);
        const lexicalScore = scoreRetrievedChunk(chunk, searchTerms);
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
          semanticScore: null,
          rerankScore: Number((((lexicalScore / 100) * 0.45) + trust.finalTrustScore * 0.55).toFixed(2)),
          matchedTerms: searchTerms,
        };
      }),
      queryText,
      topK,
      cacheHit: false,
      strategy: this.name,
    };

    setCachedSnapshot(cacheKey, snapshot);

    if (this.logWriter) {
      await this.logWriter({
        queryText,
        topK,
        filters: {
          mode: input.mode,
          language: "vi",
          terms: searchTerms,
          strategy: this.name,
          cacheHit: false,
        },
        results: retrievedChunks.map((chunk) => ({
          chunkId: chunk.id,
          title: chunk.document.title,
          category: chunk.document.category,
          sourceUrl: chunk.document.sourceUrl,
          trustScore: chunk.document.trustScore,
          finalTrustScore: computeTrustBreakdown(chunk, searchTerms, input.activeTopic).finalTrustScore,
          excerpt: chunk.content.slice(0, 180),
        })),
      });
    }

    return snapshot;
  }
}
