import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/app-error.js";
import { AuthRepository } from "./auth.repository.js";

const scrypt = promisify(scryptCallback);
const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 60 * 60 * 8;
const REFRESH_TOKEN_EXPIRES_IN_DAYS = 30;

export type AuthenticatedUser = {
  id: string;
  email: string;
  role: "USER" | "ADMIN";
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

async function verifyPassword(password: string, storedHash: string) {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash) {
    return false;
  }

  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  const storedBuffer = Buffer.from(hash, "hex");

  if (storedBuffer.length !== derivedKey.length) {
    return false;
  }

  return timingSafeEqual(storedBuffer, derivedKey);
}

function createAccessToken(user: AuthenticatedUser) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    {
      expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
    },
  );
}

function createRefreshToken() {
  return randomBytes(48).toString("hex");
}

function hashRefreshToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function serializeUser(user: {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "PENDING";
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  };
}

export class AuthService {
  constructor(private readonly repository: AuthRepository) {}

  async register(payload: {
    name: string;
    email: string;
    password: string;
  }) {
    const email = normalizeEmail(payload.email);
    const existingUser = await this.repository.findUserByEmail(email);

    if (existingUser) {
      throw new AppError(409, "CONFLICT", "Email already exists");
    }

    const passwordHash = await hashPassword(payload.password);
    const user = await this.repository.createUser({
      name: payload.name.trim(),
      email,
      passwordHash,
    });

    const tokens = await this.issueTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      user: serializeUser(user),
      tokens,
    };
  }

  async login(payload: {
    email: string;
    password: string;
  }) {
    const email = normalizeEmail(payload.email);
    const user = await this.repository.findUserByEmail(email);

    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    const passwordMatches = await verifyPassword(payload.password, user.passwordHash);
    if (!passwordMatches) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    await this.repository.touchLastLogin(user.id);

    const tokens = await this.issueTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      user: serializeUser(user),
      tokens,
    };
  }

  async getProfile(userId: string) {
    const user = await this.repository.findUserById(userId);
    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid access token");
    }

    return serializeUser(user);
  }

  async refresh(payload: { refreshToken: string }) {
    const refreshTokenHash = hashRefreshToken(payload.refreshToken);
    const storedToken = await this.repository.findActiveRefreshTokenByHash(refreshTokenHash);

    if (!storedToken || storedToken.expiresAt.getTime() <= Date.now()) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid or expired refresh token");
    }

    await this.repository.revokeRefreshTokenByHash(refreshTokenHash);
    await this.repository.touchLastLogin(storedToken.user.id);

    const tokens = await this.issueTokens({
      id: storedToken.user.id,
      email: storedToken.user.email,
      role: storedToken.user.role,
    });

    return {
      user: serializeUser(storedToken.user),
      tokens,
    };
  }

  async logout(payload: { refreshToken: string }) {
    const refreshTokenHash = hashRefreshToken(payload.refreshToken);
    await this.repository.revokeRefreshTokenByHash(refreshTokenHash);

    return {
      loggedOut: true,
    };
  }

  verifyAccessToken(token: string): AuthenticatedUser {
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
      if (!payload.sub || !payload.email || !payload.role) {
        throw new AppError(401, "UNAUTHORIZED", "Invalid access token");
      }

      return {
        id: String(payload.sub),
        email: String(payload.email),
        role: payload.role as "USER" | "ADMIN",
      };
    } catch {
      throw new AppError(401, "UNAUTHORIZED", "Invalid access token");
    }
  }

  private async issueTokens(user: AuthenticatedUser) {
    const accessToken = createAccessToken(user);
    const refreshToken = createRefreshToken();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000);

    await this.repository.revokeRefreshTokensForUser(user.id);
    await this.repository.createRefreshToken({
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
    };
  }
}
