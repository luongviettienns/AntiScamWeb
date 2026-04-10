import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from "./auth.validation.js";

type AuthControllerService = {
  register: (payload: { name: string; email: string; password: string }) => Promise<unknown>;
  login: (payload: { email: string; password: string }) => Promise<unknown>;
  refresh: (payload: { refreshToken: string }) => Promise<unknown>;
  logout: (payload: { refreshToken: string }) => Promise<unknown>;
  getProfile: (userId: string) => Promise<unknown>;
};

function getAuthenticatedUserId(req: Request) {
  const userId = req.user?.id;
  if (!userId) {
    throw new Error("Authenticated user is missing");
  }

  return userId;
}

export class AuthController {
  constructor(private readonly service: AuthControllerService) {}

  register = async (req: Request, res: Response) => {
    const body = registerSchema.parse(req.body);
    const result = await this.service.register(body);
    return sendSuccess(res, result, 201);
  };

  login = async (req: Request, res: Response) => {
    const body = loginSchema.parse(req.body);
    const result = await this.service.login(body);
    return sendSuccess(res, result);
  };

  refresh = async (req: Request, res: Response) => {
    const body = refreshSchema.parse(req.body);
    const result = await this.service.refresh(body);
    return sendSuccess(res, result);
  };

  logout = async (req: Request, res: Response) => {
    const body = logoutSchema.parse(req.body);
    const result = await this.service.logout(body);
    return sendSuccess(res, result);
  };

  me = async (req: Request, res: Response) => {
    const result = await this.service.getProfile(getAuthenticatedUserId(req));
    return sendSuccess(res, result);
  };
}
