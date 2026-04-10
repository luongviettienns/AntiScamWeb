import { Router } from "express";
import { AuthController } from "./auth.controller.js";
import { AuthRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";
import { requireAuth } from "../../middleware/auth.middleware.js";

type AuthRouteService = Pick<AuthService, "register" | "login" | "refresh" | "logout" | "getProfile">;

export function createAuthRouter(service: AuthRouteService = new AuthService(new AuthRepository())) {
  const controller = new AuthController(service);
  const router = Router();

  router.post("/register", controller.register);
  router.post("/login", controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  router.get("/me", requireAuth, controller.me);

  return router;
}

export const authRouter = createAuthRouter();
