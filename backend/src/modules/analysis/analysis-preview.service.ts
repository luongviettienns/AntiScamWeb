import { AppError } from "../../utils/app-error.js";
import { MessageRepository } from "../messages/message.repository.js";
import { AnalysisService } from "./analysis.service.js";
import { ContextService } from "./context.service.js";
import { PromptService } from "./prompt.service.js";

export class AnalysisPreviewService {
  constructor(
    private readonly repository: MessageRepository,
    private readonly contextService: ContextService,
    private readonly promptService: PromptService,
    private readonly analysisService: AnalysisService,
  ) {}

  async preview(
    userId: string,
    payload: { content: string; mode: "prompt_only" | "rag" | "rag_context"; conversationId?: string },
  ) {
    const conversation = payload.conversationId
      ? await this.repository.findConversationForUser(payload.conversationId, userId)
      : null;

    if (payload.conversationId && !conversation) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    const context = conversation
      ? await this.contextService.load(conversation.id, payload.mode)
      : {
          recentMessages: [],
          latestAnalysisSummary: null,
        };

    const retrieval = await this.promptService.prepareRetrieval({
      conversationId: conversation?.id ?? "preview",
      messageId: "preview",
      content: payload.content,
      mode: payload.mode,
      conversationSummary: conversation?.summary ?? null,
      activeTopic: conversation?.activeTopic ?? null,
    });

    return this.analysisService.preview({
      content: payload.content,
      mode: payload.mode,
      conversationSummary: conversation?.summary ?? null,
      activeTopic: conversation?.activeTopic ?? null,
      context,
      retrieval,
    });
  }
}
