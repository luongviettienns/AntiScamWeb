import { MessageRepository } from "../messages/message.repository.js";
import type { ChatRequestMode, ContextSnapshot } from "./analysis.types.js";

export class ContextService {
  constructor(private readonly repository: MessageRepository) {}

  async load(conversationId: string, mode: ChatRequestMode): Promise<ContextSnapshot> {
    const [recentMessages, latestAnalysis] = await Promise.all([
      this.repository.findRecentMessages(conversationId, mode === "rag_context" ? 4 : 2),
      this.repository.findLatestAnalysis(conversationId),
    ]);

    return {
      recentMessages: recentMessages.map((message) => ({
        senderType: message.senderType,
        content: message.content,
      })),
      latestAnalysisSummary: latestAnalysis?.summary ?? null,
    };
  }
}
