import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";

async function main() {
  const client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? "");
  const model = client.getGenerativeModel({
    model: process.env.GEMINI_MODEL ?? "gemini-1.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
    },
  });

  const result = await model.generateContent(
    'Tra ve duy nhat JSON hop le co dang {"ok":true,"provider":"gemini"}',
  );

  console.log(result.response.text());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
