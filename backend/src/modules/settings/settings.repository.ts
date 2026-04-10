import { prisma } from "../../config/prisma.js";

export class SettingsRepository {
  findByKey(key: string) {
    return prisma.systemSetting.findUnique({
      where: { key },
    });
  }

  upsertSecretSetting(input: {
    key: string;
    valueEncrypted: string;
    description?: string | null;
    updatedByUserId?: string | null;
  }) {
    return prisma.systemSetting.upsert({
      where: { key: input.key },
      create: {
        key: input.key,
        valueEncrypted: input.valueEncrypted,
        isSecret: true,
        description: input.description ?? null,
        updatedByUserId: input.updatedByUserId ?? null,
      },
      update: {
        valueEncrypted: input.valueEncrypted,
        description: input.description ?? null,
        updatedByUserId: input.updatedByUserId ?? null,
      },
    });
  }
}
