import type { RetrievalSnapshot, RetrievedEvidenceItem } from "../analysis/analysis.types.js";
import { MessageRepository } from "../messages/message.repository.js";
import {
  buildConversationTerms,
  computeTrustBreakdown,
  type RetrievalInput,
  type RetrievalStrategy,
  scoreRetrievedChunk,
} from "./retrieval-strategy.js";
import { LexicalRetrievalStrategy } from "./lexical-retrieval.strategy.js";
import { SemanticRetrievalStrategy } from "./semantic-retrieval.strategy.js";

function dedupeEvidence(items: RetrievedEvidenceItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = [item.title, item.category, item.excerpt.slice(0, 120)].join("|");
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export class HybridRetrievalStrategy implements RetrievalStrategy {
  readonly name = "hybrid" as const;
  private readonly lexical: LexicalRetrievalStrategy;
  private readonly semantic: SemanticRetrievalStrategy;

  constructor(private readonly repository: MessageRepository) {
    this.lexical = new LexicalRetrievalStrategy(repository);
    this.semantic = new SemanticRetrievalStrategy(repository);
  }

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

    const [lexicalSnapshot, semanticSnapshot] = await Promise.all([
      this.lexical.retrieve(input),
      this.semantic.retrieve(input),
    ]);

    const searchTerms = buildConversationTerms({
      content: input.content,
      activeTopic: input.activeTopic,
      summary: input.conversationSummary,
    });
    const topK = input.topK ?? Math.max(lexicalSnapshot.topK, semanticSnapshot.topK, input.mode === "rag_context" ? 3 : 2);

    const chunkById = new Map<string, (typeof lexicalSnapshot.retrievedChunks)[number]>();
    for (const chunk of [...lexicalSnapshot.retrievedChunks, ...semanticSnapshot.retrievedChunks]) {
      chunkById.set(chunk.id, chunk);
    }

    const evidenceByKey = new Map<string, RetrievedEvidenceItem>();
    for (const item of [...lexicalSnapshot.retrievedEvidence, ...semanticSnapshot.retrievedEvidence]) {
      const key = [item.title, item.category, item.excerpt.slice(0, 120)].join("|");
      const existing = evidenceByKey.get(key);
      if (!existing) {
        evidenceByKey.set(key, item);
        continue;
      }

      const merged: RetrievedEvidenceItem = {
        ...existing,
        retrievalMethod: "hybrid",
        lexicalScore: Math.max(existing.lexicalScore ?? 0, item.lexicalScore ?? 0),
        semanticScore: Math.max(existing.semanticScore ?? 0, item.semanticScore ?? 0),
        finalTrustScore: Math.max(existing.finalTrustScore ?? 0, item.finalTrustScore ?? 0),
        matchedTerms: Array.from(new Set([...(existing.matchedTerms ?? []), ...(item.matchedTerms ?? [])])),
      };
      merged.rerankScore = Number((
        (merged.lexicalScore ?? 0) / 100 * 0.25 +
        (merged.semanticScore ?? 0) * 0.45 +
        (merged.finalTrustScore ?? 0) * 0.30
      ).toFixed(2));
      evidenceByKey.set(key, merged);
    }

    const retrievedChunks = Array.from(chunkById.values())
      .sort((left, right) => {
        const leftTrust = computeTrustBreakdown(left, searchTerms, input.activeTopic).finalTrustScore;
        const rightTrust = computeTrustBreakdown(right, searchTerms, input.activeTopic).finalTrustScore;
        const leftLexical = scoreRetrievedChunk(left, searchTerms);
        const rightLexical = scoreRetrievedChunk(right, searchTerms);
        return (rightTrust * 0.55 + rightLexical * 0.45) - (leftTrust * 0.55 + leftLexical * 0.45);
      })
      .slice(0, topK);

    const retrievedEvidence = dedupeEvidence(Array.from(evidenceByKey.values()))
      .map((item) => ({
        ...item,
        retrievalMethod: "hybrid" as const,
        rerankScore: item.rerankScore ?? Number((
          ((item.lexicalScore ?? 0) / 100) * 0.25 +
          (item.semanticScore ?? 0) * 0.45 +
          (item.finalTrustScore ?? 0) * 0.30
        ).toFixed(2)),
      }))
      .sort((left, right) => (right.rerankScore ?? 0) - (left.rerankScore ?? 0))
      .slice(0, topK);

    return {
      searchTerms,
      retrievedChunks,
      retrievedEvidence,
      queryText: semanticSnapshot.queryText || lexicalSnapshot.queryText,
      topK,
      cacheHit: lexicalSnapshot.cacheHit || semanticSnapshot.cacheHit,
      strategy: this.name,
    };
  }
}
