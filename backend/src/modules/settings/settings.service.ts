import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { decryptSecret, encryptSecret, maskSecret } from "../../utils/secret-crypto.js";
import { SettingsRepository } from "./settings.repository.js";

const GEMINI_API_KEY_SETTING = "GEMINI_API_KEY";
const GEMINI_PRIMARY_MODEL_SETTING = "GEMINI_PRIMARY_MODEL";
const GEMINI_FALLBACK_MODELS_SETTING = "GEMINI_FALLBACK_MODELS";
const GEMINI_RESEARCH_PRIMARY_MODEL_SETTING = "GEMINI_RESEARCH_PRIMARY_MODEL";
const GEMINI_RESEARCH_FALLBACK_MODELS_SETTING = "GEMINI_RESEARCH_FALLBACK_MODELS";
const AVAILABLE_MODELS = ["gemini-3.1-flash-lite-preview", "gemini-3-flash-preview", "gemini-2.5-flash"];

function parseModelList(value: string | null | undefined) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function sanitizeModels(models: string[]) {
  return models.filter((model) => AVAILABLE_MODELS.includes(model));
}

function readSecretSetting(valueEncrypted: string, fallback: string) {
  try {
    return decryptSecret(valueEncrypted);
  } catch (error) {
    logger.warn(
      {
        errorMessage: error instanceof Error ? error.message : String(error),
      },
      "Failed to decrypt secret setting, falling back to env value",
    );
    return fallback;
  }
}

export class SettingsService {
  constructor(private readonly repository: SettingsRepository) {}

  async getAiSettings() {
    const [keySetting, primaryModelSetting, fallbackModelsSetting, researchPrimaryModelSetting, researchFallbackModelsSetting] = await Promise.all([
      this.repository.findByKey(GEMINI_API_KEY_SETTING),
      this.repository.findByKey(GEMINI_PRIMARY_MODEL_SETTING),
      this.repository.findByKey(GEMINI_FALLBACK_MODELS_SETTING),
      this.repository.findByKey(GEMINI_RESEARCH_PRIMARY_MODEL_SETTING),
      this.repository.findByKey(GEMINI_RESEARCH_FALLBACK_MODELS_SETTING),
    ]);

    const configured = keySetting ? Boolean(readSecretSetting(keySetting.valueEncrypted, env.GEMINI_API_KEY)) : Boolean(env.GEMINI_API_KEY);
    const apiKeyMasked = keySetting
      ? maskSecret(readSecretSetting(keySetting.valueEncrypted, env.GEMINI_API_KEY))
      : maskSecret(env.GEMINI_API_KEY);

    return {
      configured,
      provider: "gemini" as const,
      apiKeyMasked,
      source: keySetting ? ("db" as const) : env.GEMINI_API_KEY ? ("env" as const) : null,
      updatedAt: keySetting?.updatedAt ?? null,
      updatedByUserId: keySetting?.updatedByUserId ?? null,
      currentModel: primaryModelSetting?.valueEncrypted || env.GEMINI_MODEL,
      fallbackModels: sanitizeModels(parseModelList(fallbackModelsSetting?.valueEncrypted || env.GEMINI_FALLBACK_MODELS)),
      currentResearchModel: researchPrimaryModelSetting?.valueEncrypted || env.GEMINI_RESEARCH_MODEL || env.GEMINI_MODEL,
      researchFallbackModels: sanitizeModels(parseModelList(researchFallbackModelsSetting?.valueEncrypted || env.GEMINI_RESEARCH_FALLBACK_MODELS)),
      availableModels: [...AVAILABLE_MODELS],
    };
  }

  async getPublicRuntimeAiInfo() {
    const settings = await this.getAiSettings();
    return {
      provider: settings.provider,
      currentModel: settings.currentModel,
      researchModel: settings.currentResearchModel,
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
