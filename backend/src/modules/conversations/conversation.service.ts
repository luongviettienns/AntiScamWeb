import { ConversationRepository } from "./conversation.repository.js";
import { AppError } from "../../utils/app-error.js";

const DEFAULT_TITLE = "Cuoc hoi thoai moi";

export class ConversationService {
  constructor(private readonly repository: ConversationRepository) {}

  async createConversation(userId: string, title?: string) {
    return this.repository.create(userId, title?.trim() || DEFAULT_TITLE);
  }

  async listConversations(userId: string) {
    return this.repository.findManyByUser(userId);
  }

  async getConversation(userId: string, conversationId: string) {
    const conversation = await this.repository.findByIdForUser(conversationId, userId);

    if (!conversation) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    return conversation;
  }

  async updateConversation(userId: string, conversationId: string, title: string) {
    const result = await this.repository.updateForUser(conversationId, userId, title.trim());

    if (result.count === 0) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    return this.getConversation(userId, conversationId);
  }

  async deleteConversation(userId: string, conversationId: string) {
    const result = await this.repository.softDeleteForUser(conversationId, userId);

    if (result.count === 0) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    return {
      id: conversationId,
      deleted: true,
    };
  }
}
