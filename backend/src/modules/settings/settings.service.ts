import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { decryptSecret, encryptSecret, maskSecret } from "../../utils/secret-crypto.js";
import { SettingsRepository } from "./settings.repository.js";

const GEMINI_API_KEY_SETTING = "GEMINI_API_KEY";

export class SettingsService {
  constructor(private readonly repository: SettingsRepository) {}

  async getAiSettings() {
    const setting = await this.repository.findByKey(GEMINI_API_KEY_SETTING);
    if (setting) {
      const decrypted = decryptSecret(setting.valueEncrypted);
      return {
        configured: Boolean(decrypted),
        provider: "gemini" as const,
        apiKeyMasked: maskSecret(decrypted),
        source: "db" as const,
        updatedAt: setting.updatedAt,
        updatedByUserId: setting.updatedByUserId,
      };
    }

    return {
      configured: Boolean(env.GEMINI_API_KEY),
      provider: "gemini" as const,
      apiKeyMasked: maskSecret(env.GEMINI_API_KEY),
      source: env.GEMINI_API_KEY ? ("env" as const) : null,
      updatedAt: null,
      updatedByUserId: null,
    };
  }

  async testGeminiApiKey(apiKey: string) {
    const client = new GoogleGenAI({ apiKey });
    await client.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: "Reply with exactly the word OK.",
    });

    return {
      valid: true,
      message: "Gemini API key hợp lệ",
    };
  }

  async updateGeminiApiKey(input: {
    apiKey: string;
    adminUserId: string;
    applyImmediately?: boolean;
  }) {
    await this.testGeminiApiKey(input.apiKey);

    const setting = await this.repository.upsertSecretSetting({
      key: GEMINI_API_KEY_SETTING,
      valueEncrypted: encryptSecret(input.apiKey),
      description: "Gemini API key managed from admin settings",
      updatedByUserId: input.adminUserId,
    });

    logger.info(
      {
        action: "UPDATE_GEMINI_API_KEY",
        adminUserId: input.adminUserId,
        updatedAt: setting.updatedAt,
      },
      "Admin updated Gemini API key",
    );

    return {
      updated: true,
      restartRequired: true,
      message: "Đã lưu Gemini API key. Cần restart backend để áp dụng đầy đủ cho runtime hiện tại.",
      updatedAt: setting.updatedAt,
    };
  }
}
