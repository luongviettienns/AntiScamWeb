import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";

async function main() {
  const client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? "");
  const models = await client.listModels();

  const filtered = models.models
    .filter((model) => Array.isArray(model.supportedGenerationMethods) && model.supportedGenerationMethods.includes("generateContent"))
    .map((model) => ({
      name: model.name,
      displayName: model.displayName,
      supportedGenerationMethods: model.supportedGenerationMethods,
    }));

  console.log(JSON.stringify(filtered, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
