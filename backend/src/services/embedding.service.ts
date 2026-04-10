import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import type { RetrievedChunk } from "../modules/messages/message.repository.js";
import { normalizeForSearch } from "../modules/retrieval/retrieval-strategy.js";

export type EmbeddingVector = number[] | Record<string, number>;

function tokenize(value: string) {
  return normalizeForSearch(value)
    .split(/[^a-z0-9_]+/)
    .map((word) => word.trim())
    .filter((word) => word.length >= 2);
}

function buildTermFrequency(tokens: string[]) {
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  const maxCount = Math.max(...counts.values(), 1);
  const vector: Record<string, number> = {};
  for (const [token, count] of counts.entries()) {
    vector[token] = Number((count / maxCount).toFixed(4));
  }
  return vector;
}

export function cosineSimilarity(left: EmbeddingVector, right: EmbeddingVector) {
  if (Array.isArray(left) && Array.isArray(right)) {
    const length = Math.min(left.length, right.length);
    let dot = 0;
    let leftMagnitude = 0;
    let rightMagnitude = 0;

    for (let index = 0; index < length; index += 1) {
      const leftValue = left[index] ?? 0;
      const rightValue = right[index] ?? 0;
      dot += leftValue * rightValue;
      leftMagnitude += leftValue * leftValue;
      rightMagnitude += rightValue * rightValue;
    }

    if (leftMagnitude === 0 || rightMagnitude === 0) {
      return 0;
    }

    return Number((dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude))).toFixed(4));
  }

  const leftMap = Array.isArray(left) ? {} : left;
  const rightMap = Array.isArray(right) ? {} : right;
  const allKeys = new Set([...Object.keys(leftMap), ...Object.keys(rightMap)]);

  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  for (const key of allKeys) {
    const leftValue = leftMap[key] ?? 0;
    const rightValue = rightMap[key] ?? 0;
    dot += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) {
    return 0;
  }

  return Number((dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude))).toFixed(4));
}

export class EmbeddingService {
  readonly provider = env.EMBEDDING_PROVIDER;
  readonly model = env.EMBEDDING_MODEL;
  private readonly geminiClient = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;

  buildKnowledgeText(input: {
    title: string;
    category: string;
    sourceType: string;
    sourceName?: string | null;
    content: string;
  }) {
    return [
      input.title,
      input.category.replaceAll("_", " "),
      input.sourceType,
      input.sourceName ?? "",
      input.content,
    ].filter(Boolean).join(" \n");
  }

  private embedTextInternal(value: string) {
    return buildTermFrequency(tokenize(value));
  }

  async embedText(value: string): Promise<EmbeddingVector> {
    if (this.provider === "gemini" && this.geminiClient) {
      try {
        const response = await this.geminiClient.models.embedContent({
          model: this.model,
          contents: [value],
          config: {
            outputDimensionality: env.QDRANT_VECTOR_SIZE,
          },
        });
        const values = response.embeddings?.[0]?.values;
        if (Array.isArray(values) && values.length > 0) {
          return values;
        }
      } catch (error) {
        logger.warn(
          {
            provider: this.provider,
            model: this.model,
            errorMessage: error instanceof Error ? error.message : String(error),
          },
          "Embedding provider failed, falling back to internal embedding",
        );
      }
    }

    return this.embedTextInternal(value);
  }

  async embedKnowledgeChunk(chunk: RetrievedChunk) {
    return this.embedText(this.buildKnowledgeText({
      title: chunk.document.title,
      category: chunk.document.category,
      sourceType: chunk.document.sourceType,
      sourceName: chunk.document.sourceName,
      content: chunk.content,
    }));
  }
}
