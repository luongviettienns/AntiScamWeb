import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { logger } from "../config/logger.js";
import { AppError } from "../utils/app-error.js";
import { sendError } from "../utils/api-response.js";

export function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid request body", err.issues);
  }

  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details ?? []);
  }

  if (err instanceof Error && err.message === "Authenticated user is missing") {
    return sendError(res, 401, "UNAUTHORIZED", "Invalid access token");
  }

  logger.error({ err }, "Unhandled error");
  return sendError(res, 500, "INTERNAL_SERVER_ERROR", "Unexpected server error");
}
