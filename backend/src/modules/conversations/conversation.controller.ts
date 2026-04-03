import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { createConversationSchema, updateConversationSchema } from "./conversation.validation.js";

type ConversationControllerService = {
  createConversation: (userId: string, title?: string) => Promise<{
    id: string;
    title: string;
    summary: string | null;
    lastRiskLevel: "LOW" | "MEDIUM" | "HIGH" | null;
    lastRiskScore: number | null;
    createdAt: Date;
  }>;
  listConversations: (userId: string) => Promise<
    Array<{
      id: string;
      title: string;
      summary: string | null;
      lastRiskLevel: "LOW" | "MEDIUM" | "HIGH" | null;
      lastRiskScore: number | null;
      lastMessageAt: Date | null;
      updatedAt: Date;
    }>
  >;
  getConversation: (userId: string, conversationId: string) => Promise<{
    id: string;
    title: string;
    summary: string | null;
    activeTopic: string | null;
    lastRiskLevel: "LOW" | "MEDIUM" | "HIGH" | null;
    lastRiskScore: number | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  updateConversation: (userId: string, conversationId: string, title: string) => Promise<{
    id: string;
    title: string;
    summary: string | null;
    activeTopic: string | null;
    lastRiskLevel: "LOW" | "MEDIUM" | "HIGH" | null;
    lastRiskScore: number | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  deleteConversation: (userId: string, conversationId: string) => Promise<{
    id: string;
    deleted: boolean;
  }>;
};

function getUserId(req: Request) {
  if (!req.user?.id) {
    throw new Error("Authenticated user is missing");
  }

  return req.user.id;
}

export class ConversationController {
  constructor(private readonly service: ConversationControllerService) {}

  createConversation = async (req: Request, res: Response) => {
    const body = createConversationSchema.parse(req.body);
    const conversation = await this.service.createConversation(getUserId(req), body.title);

    return sendSuccess(
      res,
      {
        id: conversation.id,
        title: conversation.title,
        summary: conversation.summary,
        lastRiskLevel: conversation.lastRiskLevel,
        lastRiskScore: conversation.lastRiskScore,
        createdAt: conversation.createdAt,
      },
      201,
    );
  };

  listConversations = async (req: Request, res: Response) => {
    const conversations = await this.service.listConversations(getUserId(req));

    return sendSuccess(res, {
      items: conversations.map((conversation: (typeof conversations)[number]) => ({
        id: conversation.id,
        title: conversation.title,
        summary: conversation.summary,
        lastRiskLevel: conversation.lastRiskLevel,
        lastRiskScore: conversation.lastRiskScore,
        lastMessageAt: conversation.lastMessageAt,
        updatedAt: conversation.updatedAt,
      })),
      pagination: {
        cursor: null,
        hasMore: false,
      },
    });
  };

  getConversation = async (req: Request, res: Response) => {
    const conversationId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const conversation = await this.service.getConversation(getUserId(req), conversationId);

    return sendSuccess(res, {
      id: conversation.id,
      title: conversation.title,
      summary: conversation.summary,
      activeTopic: conversation.activeTopic,
      lastRiskLevel: conversation.lastRiskLevel,
      lastRiskScore: conversation.lastRiskScore,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    });
  };

  updateConversation = async (req: Request, res: Response) => {
    const conversationId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const body = updateConversationSchema.parse(req.body);
    const conversation = await this.service.updateConversation(getUserId(req), conversationId, body.title);

    return sendSuccess(res, {
      id: conversation.id,
      title: conversation.title,
      summary: conversation.summary,
      activeTopic: conversation.activeTopic,
      lastRiskLevel: conversation.lastRiskLevel,
      lastRiskScore: conversation.lastRiskScore,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    });
  };

  deleteConversation = async (req: Request, res: Response) => {
    const conversationId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await this.service.deleteConversation(getUserId(req), conversationId);
    return sendSuccess(res, result);
  };
}
