import { prisma } from "../../config/prisma.js";

export class ConversationRepository {
  async create(userId: string, title: string) {
    return prisma.conversation.create({
      data: {
        userId,
        title,
      },
    });
  }

  async findManyByUser(userId: string) {
    return prisma.conversation.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
  }

  async findByIdForUser(id: string, userId: string) {
    return prisma.conversation.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });
  }

  async updateForUser(id: string, userId: string, title: string) {
    return prisma.conversation.updateMany({
      where: {
        id,
        userId,
        deletedAt: null,
      },
      data: {
        title,
      },
    });
  }

  async softDeleteForUser(id: string, userId: string) {
    return prisma.conversation.updateMany({
      where: {
        id,
        userId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }
}
