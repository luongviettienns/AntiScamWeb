import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/app-error.js";

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const bucket = new Map<string, RateLimitEntry>();

export function createRateLimitMiddleware(options: {
  windowMs: number;
  limit: number;
  keyPrefix: string;
}) {
  return function rateLimit(req: Request, _res: Response, next: NextFunction) {
    const actor = req.user?.id ?? req.ip ?? "anonymous";
    const key = `${options.keyPrefix}:${actor}`;
    const now = Date.now();
    const current = bucket.get(key);

    if (!current || current.resetAt <= now) {
      bucket.set(key, {
        count: 1,
        resetAt: now + options.windowMs,
      });
      return next();
    }

    if (current.count >= options.limit) {
      return next(new AppError(429, "RATE_LIMITED", "Too many requests"));
    }

    current.count += 1;
    bucket.set(key, current);
    return next();
  };
}
