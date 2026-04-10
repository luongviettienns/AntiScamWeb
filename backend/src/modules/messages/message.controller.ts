import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { createMessageSchema, listMessagesQuerySchema } from "./message.validation.js";

type MessageControllerService = {
  createMessage: (
    userId: string,
    conversationId: string,
    payload: { content: string; mode: "auto" | "prompt_only" | "rag" | "rag_context" | "research"; attachments: object[] },
  ) => Promise<unknown>;
  listMessages: (
    userId: string,
    conversationId: string,
    query: { cursor?: string; limit: number },
  ) => Promise<unknown>;
};

function getUserId(req: Request) {
  if (!req.user?.id) {
    throw new Error("Authenticated user is missing");
  }

  return req.user.id;
}

function getConversationId(req: Request) {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export class MessageController {
  constructor(private readonly service: MessageControllerService) {}

  createMessage = async (req: Request, res: Response) => {
    const body = createMessageSchema.parse(req.body);
    const result = await this.service.createMessage(getUserId(req), getConversationId(req), body);

    return sendSuccess(res, result, 201);
  };

  listMessages = async (req: Request, res: Response) => {
    const query = listMessagesQuerySchema.parse(req.query);
    const result = await this.service.listMessages(getUserId(req), getConversationId(req), query);
    return sendSuccess(res, result);
  };
}
