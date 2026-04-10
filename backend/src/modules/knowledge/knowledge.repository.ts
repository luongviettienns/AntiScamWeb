import { prisma } from "../../config/prisma.js";

export class KnowledgeRepository {
  async createDocument(params: {
    title: string;
    sourceType: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
    sourceName?: string | null;
    sourceUrl?: string | null;
    category: string;
    contentRaw: string;
    trustScore: number;
    language: string;
    publishedAt?: Date | null;
  }) {
    return prisma.knowledgeDocument.create({
      data: {
        title: params.title,
        sourceType: params.sourceType,
        sourceName: params.sourceName ?? null,
        sourceUrl: params.sourceUrl ?? null,
        category: params.category,
        contentRaw: params.contentRaw,
        trustScore: params.trustScore,
        language: params.language,
        publishedAt: params.publishedAt ?? null,
      },
    });
  }

  async findById(id: string) {
    return prisma.knowledgeDocument.findUnique({
      where: { id },
      include: {
        chunks: {
          orderBy: { chunkIndex: "asc" },
        },
      },
    });
  }

  async list(params: {
    limit: number;
    cursor?: string;
    status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
  }) {
    return prisma.knowledgeDocument.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(params.cursor
        ? {
            cursor: { id: params.cursor },
            skip: 1,
          }
        : {}),
      take: params.limit + 1,
      include: {
        _count: {
          select: {
            chunks: true,
          },
        },
      },
    });
  }

  async updateDocument(
    id: string,
    data: {
      title?: string;
      sourceType?: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
      sourceName?: string | null;
      sourceUrl?: string | null;
      category?: string;
      contentRaw?: string;
      trustScore?: number;
      language?: string;
      status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
      publishedAt?: Date | null;
    },
  ) {
    return prisma.knowledgeDocument.update({
      where: { id },
      data,
    });
  }

  async archiveDocument(id: string) {
    return prisma.knowledgeDocument.update({
      where: { id },
      data: {
        status: "ARCHIVED",
      },
    });
  }

  async replaceChunks(documentId: string, chunks: Array<{ chunkIndex: number; content: string; metadata: object }>) {
    return prisma.$transaction(async (tx) => {
      await tx.knowledgeChunk.deleteMany({
        where: { documentId },
      });

      if (chunks.length > 0) {
        await tx.knowledgeChunk.createMany({
          data: chunks.map((chunk) => ({
            documentId,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            metadata: chunk.metadata,
          })),
        });
      }

      return tx.knowledgeChunk.findMany({
        where: { documentId },
        orderBy: { chunkIndex: "asc" },
      });
    });
  }

  async updateChunkMetadata(documentId: string, metadata: object) {
    return prisma.knowledgeChunk.updateMany({
      where: { documentId },
      data: {
        metadata,
      },
    });
  }

  async listChunksByDocumentId(documentId: string) {
    return prisma.knowledgeChunk.findMany({
      where: { documentId },
      orderBy: { chunkIndex: "asc" },
      include: {
        document: true,
      },
    });
  }

  async updateChunkVectorRefs(items: Array<{ id: string; vectorRef: string | null }>) {
    return prisma.$transaction(
      items.map((item) => prisma.knowledgeChunk.update({
        where: { id: item.id },
        data: { vectorRef: item.vectorRef },
      })),
    );
  }
}
