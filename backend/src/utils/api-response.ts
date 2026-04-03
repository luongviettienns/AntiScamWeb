import type { Response } from "express";

export function sendSuccess<T>(res: Response, data: T, statusCode = 200, meta: Record<string, unknown> = {}) {
  return res.status(statusCode).json({
    success: true,
    data,
    meta,
    error: null,
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: unknown = [],
) {
  return res.status(statusCode).json({
    success: false,
    data: null,
    meta: {},
    error: {
      code,
      message,
      details,
    },
  });
}
