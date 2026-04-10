import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/app-error.js";
import { VectorStoreService } from "../../services/vector-store.service.js";
import { KnowledgeRepository } from "./knowledge.repository.js";

function chunkContent(content: string) {
  const normalized = content.replace(/\r/g, "").trim();
  if (!normalized) {
    return [];
  }

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks = paragraphs.length > 0 ? paragraphs : [normalized];
  return chunks.map((chunk, index) => ({
    chunkIndex: index,
    content: chunk.slice(0, 4000),
    metadata: {
      length: chunk.length,
    },
  }));
}

function buildTrustMetadata(payload: {
  sourceType: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
  trustScore: number;
  verificationStatus?: "UNVERIFIED" | "PARTIALLY_VERIFIED" | "VERIFIED";
  editorNote?: string | null;
}) {
  return {
    sourceType: payload.sourceType,
    trustScore: payload.trustScore,
    verificationStatus: payload.verificationStatus ?? "UNVERIFIED",
    editorNote: payload.editorNote ?? null,
    embeddingVersion: "internal-bow-v1",
  };
}

function mapDocumentSummary(
  document: {
    id: string;
    title: string;
    status: "DRAFT" | "ACTIVE" | "ARCHIVED";
    createdAt: Date;
  },
  chunkCount: number,
) {
  return {
    id: document.id,
    title: document.title,
    status: document.status,
    chunkCount,
    createdAt: document.createdAt,
  };
}

export class KnowledgeService {
  constructor(
    private readonly repository: KnowledgeRepository,
    private readonly vectorStore = new VectorStoreService(),
  ) {}

  private async syncVectorIndex(documentId: string) {
    const chunks = await this.repository.listChunksByDocumentId(documentId);
    if (chunks.length === 0) {
      return { indexed: 0, vectorStore: false };
    }

    const mappedChunks = chunks.map((chunk) => ({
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
    }));

    const ensured = await this.vectorStore.ensureCollection().catch((error) => {
      logger.warn({ errorMessage: error instanceof Error ? error.message : String(error), documentId }, "Vector collection ensure failed");
      return false;
    });

    const indexed = ensured
      ? await this.vectorStore.upsertKnowledgeChunks(mappedChunks).catch((error) => {
          logger.warn({ errorMessage: error instanceof Error ? error.message : String(error), documentId }, "Vector upsert failed");
          return false;
        })
      : false;

    if (indexed) {
      await this.repository.updateChunkVectorRefs(mappedChunks.map((chunk) => ({ id: chunk.id, vectorRef: chunk.id })));
    }

    return { indexed: mappedChunks.length, vectorStore: indexed };
  }

  async create(payload: {
    title: string;
    sourceType: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
    sourceName?: string | null;
    sourceUrl?: string | null;
    category: string;
    content: string;
    trustScore: number;
    language: string;
    publishedAt?: string | null;
    verificationStatus?: "UNVERIFIED" | "PARTIALLY_VERIFIED" | "VERIFIED";
    editorNote?: string | null;
  }) {
    const document = await this.repository.createDocument({
      title: payload.title,
      sourceType: payload.sourceType,
      sourceName: payload.sourceName,
      sourceUrl: payload.sourceUrl,
      category: payload.category,
      contentRaw: payload.content,
      trustScore: payload.trustScore,
      language: payload.language,
      publishedAt: payload.publishedAt ? new Date(payload.publishedAt) : null,
    });

    const chunks = chunkContent(payload.content);
    await this.repository.replaceChunks(document.id, chunks);
    await this.repository.updateChunkMetadata(
      document.id,
      buildTrustMetadata({
        sourceType: payload.sourceType,
        trustScore: payload.trustScore,
        verificationStatus: payload.verificationStatus,
        editorNote: payload.editorNote,
      }),
    );
    await this.syncVectorIndex(document.id);

    return mapDocumentSummary(document, chunks.length);
  }

  async list(query: {
    limit: number;
    cursor?: string;
    status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
  }) {
    const documents = await this.repository.list(query);
    const hasMore = documents.length > query.limit;
    const visibleDocuments = hasMore ? documents.slice(0, query.limit) : documents;

    return {
      items: visibleDocuments.map((document) => ({
        id: document.id,
        title: document.title,
        status: document.status,
        chunkCount: document._count.chunks,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      })),
      pagination: {
        cursor: hasMore ? visibleDocuments[visibleDocuments.length - 1]?.id ?? null : null,
        hasMore,
      },
    };
  }

  async getById(id: string) {
    const document = await this.repository.findById(id);
    if (!document) {
      throw new AppError(404, "NOT_FOUND", "Knowledge document not found");
    }

    return {
      id: document.id,
      title: document.title,
      sourceType: document.sourceType,
      sourceName: document.sourceName,
      sourceUrl: document.sourceUrl,
      category: document.category,
      content: document.contentRaw,
      trustScore: Number(document.trustScore),
      language: document.language,
      status: document.status,
      publishedAt: document.publishedAt,
      verificationStatus:
        typeof document.chunks[0]?.metadata === "object" && document.chunks[0]?.metadata && "verificationStatus" in document.chunks[0].metadata
          ? ((document.chunks[0].metadata as Record<string, unknown>).verificationStatus ?? "UNVERIFIED")
          : "UNVERIFIED",
      editorNote:
        typeof document.chunks[0]?.metadata === "object" && document.chunks[0]?.metadata && "editorNote" in document.chunks[0].metadata
          ? ((document.chunks[0].metadata as Record<string, unknown>).editorNote ?? null)
          : null,
      chunkCount: document.chunks.length,
      chunks: document.chunks.map((chunk) => ({
        id: chunk.id,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        metadata: chunk.metadata,
      })),
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }

  async update(
    id: string,
    payload: {
      title?: string;
      sourceType?: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
      sourceName?: string | null;
      sourceUrl?: string | null;
      category?: string;
      content?: string;
      trustScore?: number;
      language?: string;
      status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
      publishedAt?: string | null;
      verificationStatus?: "UNVERIFIED" | "PARTIALLY_VERIFIED" | "VERIFIED";
      editorNote?: string | null;
    },
  ) {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Knowledge document not found");
    }

    const updated = await this.repository.updateDocument(id, {
      title: payload.title,
      sourceType: payload.sourceType,
      sourceName: payload.sourceName,
      sourceUrl: payload.sourceUrl,
      category: payload.category,
      contentRaw: payload.content,
      trustScore: payload.trustScore,
      language: payload.language,
      status: payload.status,
      publishedAt: payload.publishedAt !== undefined ? (payload.publishedAt ? new Date(payload.publishedAt) : null) : undefined,
    });

    if (payload.content !== undefined) {
      await this.repository.replaceChunks(id, chunkContent(payload.content));
    }

    if (
      payload.content !== undefined ||
      payload.trustScore !== undefined ||
      payload.sourceType !== undefined ||
      payload.verificationStatus !== undefined ||
      payload.editorNote !== undefined
    ) {
      await this.repository.updateChunkMetadata(
        id,
        buildTrustMetadata({
          sourceType: payload.sourceType ?? existing.sourceType,
          trustScore: payload.trustScore ?? Number(existing.trustScore),
          verificationStatus:
            payload.verificationStatus ??
            (((existing.chunks[0]?.metadata as Record<string, unknown> | undefined)?.verificationStatus as
              | "UNVERIFIED"
              | "PARTIALLY_VERIFIED"
              | "VERIFIED"
              | undefined) ?? "UNVERIFIED"),
          editorNote:
            payload.editorNote ??
            (((existing.chunks[0]?.metadata as Record<string, unknown> | undefined)?.editorNote as string | null | undefined) ?? null),
        }),
      );
    }

    const document = await this.repository.findById(updated.id);
    if (!document) {
      throw new AppError(404, "NOT_FOUND", "Knowledge document not found");
    }

    await this.syncVectorIndex(updated.id);

    return {
      id: document.id,
      title: document.title,
      status: document.status,
      chunkCount: document.chunks.length,
      updatedAt: document.updatedAt,
    };
  }

  async remove(id: string) {
    const document = await this.repository.findById(id);
    if (!document) {
      throw new AppError(404, "NOT_FOUND", "Knowledge document not found");
    }

    const archived = await this.repository.archiveDocument(id);
    return {
      id: archived.id,
      deleted: true,
    };
  }

  async reindex(id: string) {
    const document = await this.repository.findById(id);
    if (!document) {
      throw new AppError(404, "NOT_FOUND", "Knowledge document not found");
    }

    const chunks = chunkContent(document.contentRaw);
    const savedChunks = await this.repository.replaceChunks(id, chunks);
    await this.repository.updateChunkMetadata(
      id,
      buildTrustMetadata({
        sourceType: document.sourceType,
        trustScore: Number(document.trustScore),
        verificationStatus:
          (((document.chunks[0]?.metadata as Record<string, unknown> | undefined)?.verificationStatus as
            | "UNVERIFIED"
            | "PARTIALLY_VERIFIED"
            | "VERIFIED"
            | undefined) ?? "UNVERIFIED"),
        editorNote:
          (((document.chunks[0]?.metadata as Record<string, unknown> | undefined)?.editorNote as string | null | undefined) ?? null),
      }),
    );
    const vectorSync = await this.syncVectorIndex(id);

    return {
      id,
      chunkCount: savedChunks.length,
      reindexed: true,
      vectorIndexed: vectorSync.vectorStore,
    };
  }
}
