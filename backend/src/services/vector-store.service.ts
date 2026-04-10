import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import type { RetrievedChunk } from "../modules/messages/message.repository.js";
import { EmbeddingService, cosineSimilarity, type EmbeddingVector } from "./embedding.service.js";

export type SemanticSearchResult = {
  chunk: RetrievedChunk;
  score: number;
};

type QdrantPoint = {
  id: string | number;
  score: number;
  payload?: {
    chunkId?: string;
    documentId?: string;
    title?: string;
    category?: string;
  };
};

function toQdrantPointId(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

export class VectorStoreService {
  constructor(private readonly embeddingService = new EmbeddingService()) {}

  private get useQdrant() {
    return env.VECTOR_STORE_PROVIDER === "qdrant" && Boolean(env.QDRANT_URL);
  }

  private async searchInternal(query: string, chunks: RetrievedChunk[], topK: number, minScore = 0.2): Promise<SemanticSearchResult[]> {
    const queryVector = await this.embeddingService.embedText(query);

    const scored = await Promise.all(
      chunks.map(async (chunk) => ({
        chunk,
        score: cosineSimilarity(queryVector, await this.embeddingService.embedKnowledgeChunk(chunk)),
      })),
    );

    return scored
      .filter((item) => item.score >= minScore)
      .sort((left, right) => right.score - left.score)
      .slice(0, topK);
  }

  async ensureCollection() {
    if (!this.useQdrant) {
      return false;
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (env.QDRANT_API_KEY) {
      headers["api-key"] = env.QDRANT_API_KEY;
    }

    const response = await fetch(`${env.QDRANT_URL}/collections/${env.QDRANT_COLLECTION}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        vectors: {
          size: env.QDRANT_VECTOR_SIZE,
          distance: "Cosine",
        },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      if (response.status === 409) {
        return true;
      }
      logger.warn({ status: response.status, body: text }, "Qdrant ensureCollection failed");
      return false;
    }

    return true;
  }

  async upsertKnowledgeChunks(chunks: RetrievedChunk[]) {
    if (!this.useQdrant || chunks.length === 0) {
      return false;
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (env.QDRANT_API_KEY) {
      headers["api-key"] = env.QDRANT_API_KEY;
    }

    const points = await Promise.all(chunks.map(async (chunk) => ({
      id: toQdrantPointId(chunk.id),
      vector: await this.embeddingService.embedKnowledgeChunk(chunk),
      payload: {
        chunkId: chunk.id,
        documentId: chunk.document.id,
        title: chunk.document.title,
        category: chunk.document.category,
      },
    })));

    const response = await fetch(`${env.QDRANT_URL}/collections/${env.QDRANT_COLLECTION}/points`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ points }),
    });

    if (!response.ok) {
      const text = await response.text();
      logger.warn({ status: response.status, body: text }, "Qdrant upsertKnowledgeChunks failed");
      return false;
    }

    return true;
  }

  async search(query: string, chunks: RetrievedChunk[], topK: number, minScore = 0.2): Promise<SemanticSearchResult[]> {
    if (!this.useQdrant) {
      return this.searchInternal(query, chunks, topK, minScore);
    }

    try {
      const queryVector = await this.embeddingService.embedText(query);
      if (!Array.isArray(queryVector)) {
        return this.searchInternal(query, chunks, topK, minScore);
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (env.QDRANT_API_KEY) {
        headers["api-key"] = env.QDRANT_API_KEY;
      }

      const response = await fetch(`${env.QDRANT_URL}/collections/${env.QDRANT_COLLECTION}/points/search`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          vector: queryVector,
          limit: topK,
          with_payload: true,
          score_threshold: minScore,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        logger.warn({ status: response.status, body: text }, "Qdrant search failed, falling back to internal search");
        return this.searchInternal(query, chunks, topK, minScore);
      }

      const body = await response.json() as { result?: QdrantPoint[] };
      const byChunkId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
      const mapped = (body.result ?? [])
        .map((point) => {
          const chunkId = String(point.payload?.chunkId ?? point.id);
          const chunk = byChunkId.get(chunkId);
          if (!chunk) {
            return null;
          }

          return {
            chunk,
            score: Number(point.score.toFixed(4)),
          } satisfies SemanticSearchResult;
        })
        .filter((item): item is SemanticSearchResult => Boolean(item));

      if (mapped.length > 0) {
        return mapped;
      }
    } catch (error) {
      logger.warn(
        { errorMessage: error instanceof Error ? error.message : String(error) },
        "Vector store search failed, falling back to internal search",
      );
    }

    return this.searchInternal(query, chunks, topK, minScore);
  }
}
