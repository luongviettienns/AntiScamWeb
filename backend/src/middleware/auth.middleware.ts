import type { NextFunction, Request, Response } from "express";
import { AuthRepository } from "../modules/auth/auth.repository.js";
import { AuthService, type AuthenticatedUser } from "../modules/auth/auth.service.js";
import { AppError } from "../utils/app-error.js";

const authService = new AuthService(new AuthRepository());

function getBearerToken(req: Request) {
  const authorization = req.header("authorization");
  if (!authorization) {
    return null;
  }

  const [scheme, token] = authorization.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return null;
  }

  return token;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return next(new AppError(401, "UNAUTHORIZED", "Missing bearer token"));
  }

  try {
    req.user = authService.verifyAccessToken(token);
    return next();
  } catch (error) {
    return next(error);
  }
}

export function attachOptionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    req.user = authService.verifyAccessToken(token);
    return next();
  } catch {
    return next();
  }
}

export function requireRole(...roles: AuthenticatedUser["role"][]) {
  return function checkRole(req: Request, _res: Response, next: NextFunction) {
    if (!req.user) {
      return next(new AppError(401, "UNAUTHORIZED", "Missing authenticated user"));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, "FORBIDDEN", "You do not have permission to access this resource"));
    }

    return next();
  };
}

export const requireAdmin = [requireAuth, requireRole("ADMIN")];
