import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { createKnowledgeSchema, listKnowledgeQuerySchema, updateKnowledgeSchema } from "./knowledge.validation.js";

type KnowledgeControllerService = {
  create: (payload: {
    title: string;
    sourceType: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
    sourceName?: string | null;
    sourceUrl?: string | null;
    category: string;
    content: string;
    trustScore: number;
    language: string;
    publishedAt?: string | null;
  }) => Promise<unknown>;
  list: (query: { limit: number; cursor?: string; status?: "DRAFT" | "ACTIVE" | "ARCHIVED" }) => Promise<unknown>;
  getById: (id: string) => Promise<unknown>;
  update: (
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
    },
  ) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  reindex: (id: string) => Promise<unknown>;
};

function getId(req: Request) {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export class KnowledgeController {
  constructor(private readonly service: KnowledgeControllerService) {}

  create = async (req: Request, res: Response) => {
    const body = createKnowledgeSchema.parse(req.body);
    const result = await this.service.create(body);
    return sendSuccess(res, result, 201);
  };

  list = async (req: Request, res: Response) => {
    const query = listKnowledgeQuerySchema.parse(req.query);
    const result = await this.service.list(query);
    return sendSuccess(res, result);
  };

  getById = async (req: Request, res: Response) => {
    const result = await this.service.getById(getId(req));
    return sendSuccess(res, result);
  };

  update = async (req: Request, res: Response) => {
    const body = updateKnowledgeSchema.parse(req.body);
    const result = await this.service.update(getId(req), body);
    return sendSuccess(res, result);
  };

  remove = async (req: Request, res: Response) => {
    const result = await this.service.remove(getId(req));
    return sendSuccess(res, result);
  };

  reindex = async (req: Request, res: Response) => {
    const result = await this.service.reindex(getId(req));
    return sendSuccess(res, result);
  };
}
