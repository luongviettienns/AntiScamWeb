import type { RetrievedChunk } from "../messages/message.repository.js";
import type { ChatRequestMode, RetrievalMethod, RetrievalSnapshot } from "../analysis/analysis.types.js";

export type RetrievalInput = {
  content: string;
  mode: ChatRequestMode;
  conversationSummary?: string | null;
  activeTopic?: string | null;
  topK?: number;
};

export type RetrievalLogWriter = (entry: {
  queryText: string;
  topK: number;
  filters: object;
  results: object[];
}) => Promise<void> | void;

export interface RetrievalStrategy {
  readonly name: RetrievalMethod;
  retrieve(input: RetrievalInput): Promise<RetrievalSnapshot>;
}

export function normalizeForSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function buildTermsFromText(value: string) {
  return Array.from(
    new Set(
      normalizeForSearch(value)
        .split(/[^a-z0-9_]+/)
        .map((word) => word.trim())
        .filter((word) => word.length >= 3),
    ),
  ).slice(0, 10);
}

export function buildConversationTerms(input: {
  content: string;
  activeTopic?: string | null;
  summary?: string | null;
}) {
  const merged = [input.content, input.activeTopic ?? "", input.summary ?? ""].join(" ");
  const words = buildTermsFromText(merged);
  const priorityTerms = ["lua", "dao", "otp", "chuyen", "tien", "tai", "khoan", "link", "ngan", "hang"];
  return Array.from(new Set([...priorityTerms.filter((term) => words.includes(term)), ...words])).slice(0, 10);
}

export function extractNormalizedPhoneNumbers(value: string) {
  const matches = value.match(/(?:\+?84|0)\d{8,10}/g) ?? [];
  return Array.from(new Set(matches.map((item) => item.replace(/\D/g, "")).filter((item) => item.length >= 9)));
}

export function extractDomainCandidates(value: string) {
  const normalized = normalizeForSearch(value);
  const matches = normalized.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+/g) ?? [];
  return Array.from(new Set(matches.map((item) => item.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, ""))));
}

export function isExactLookupQuery(content: string) {
  return extractNormalizedPhoneNumbers(content).length === 1 || extractDomainCandidates(content).length >= 1;
}

export function scoreRetrievedChunk(chunk: RetrievedChunk, searchTerms: string[]) {
  const searchable = normalizeForSearch(
    [chunk.content, chunk.document.title, chunk.document.category, chunk.document.sourceName ?? ""].join(" "),
  );
  const matchCount = searchTerms.reduce((count, term) => count + (searchable.includes(term) ? 1 : 0), 0);
  return matchCount * 10 + chunk.document.trustScore;
}

export function computeTrustBreakdown(
  chunk: RetrievedChunk,
  searchTerms: string[],
  activeTopic?: string | null,
) {
  const sourceTrustScore = Number(chunk.document.trustScore.toFixed(2));
  const matchScore = Number(
    Math.min(1, scoreRetrievedChunk(chunk, searchTerms) / Math.max(searchTerms.length * 10 + 1, 1)).toFixed(2),
  );
  const freshnessScore = chunk.document.publishedAt
    ? Number(
        Math.max(0.4, 1 - (Date.now() - chunk.document.publishedAt.getTime()) / (1000 * 60 * 60 * 24 * 365 * 3)).toFixed(2),
      )
    : 0.6;
  const contextFitScore =
    activeTopic && normalizeForSearch(chunk.document.category).includes(normalizeForSearch(activeTopic.replaceAll("_", " ")))
      ? 1
      : 0.65;
  const finalTrustScore = Number(
    (sourceTrustScore * 0.45 + freshnessScore * 0.15 + matchScore * 0.25 + contextFitScore * 0.15).toFixed(2),
  );

  const trustReasons = [
    `sourceTrustScore=${sourceTrustScore}`,
    `freshnessScore=${freshnessScore}`,
    `matchScore=${matchScore}`,
    `contextFitScore=${contextFitScore}`,
  ];

  return {
    sourceTrustScore,
    freshnessScore,
    matchScore,
    contextFitScore,
    finalTrustScore,
    trustReasons,
  };
}

export function toRetrievedEvidence(chunks: RetrievedChunk[], retrievalMethod: RetrievalMethod = "lexical") {
  return chunks.map((chunk) => {
    const trust = computeTrustBreakdown(chunk, [], null);
    return {
      title: chunk.document.title,
      category: chunk.document.category,
      sourceName: chunk.document.sourceName,
      sourceUrl: chunk.document.sourceUrl,
      trustScore: chunk.document.trustScore,
      finalTrustScore: trust.finalTrustScore,
      trustReasons: trust.trustReasons,
      excerpt: chunk.content.slice(0, 220),
      retrievalMethod,
      lexicalScore: null,
      semanticScore: null,
      rerankScore: trust.finalTrustScore,
      matchedTerms: [],
    };
  });
}

export function toSearchResultItems(
  chunks: RetrievedChunk[],
  searchTerms: string[],
  topK: number,
  activeTopic?: string | null,
) {
  return chunks
    .map((chunk) => {
      const trust = computeTrustBreakdown(chunk, searchTerms, activeTopic);
      const lexicalScore = scoreRetrievedChunk(chunk, searchTerms);
      const semanticScore = Number((lexicalScore / Math.max(searchTerms.length * 10 + 1, 1)).toFixed(2));
      const finalScore = Number((semanticScore * 0.55 + trust.finalTrustScore * 0.45).toFixed(2));

      return {
        documentId: chunk.document.id,
        chunkId: chunk.id,
        title: chunk.document.title,
        semanticScore,
        finalScore,
        snippet: chunk.content.slice(0, 220),
        sourceType: chunk.document.sourceType,
        trustScore: chunk.document.trustScore,
        sourceTrustScore: trust.sourceTrustScore,
        freshnessScore: trust.freshnessScore,
        matchScore: trust.matchScore,
        contextFitScore: trust.contextFitScore,
        finalTrustScore: trust.finalTrustScore,
        trustReasons: trust.trustReasons,
        retrievalMethod: "lexical" as RetrievalMethod,
        matchedTerms: searchTerms,
      };
    })
    .sort((left, right) => right.finalScore - left.finalScore)
    .slice(0, topK);
}
