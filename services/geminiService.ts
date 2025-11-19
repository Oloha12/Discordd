import { GoogleGenAI } from "@google/genai";

// Initialize the Gemini API client
const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.warn("API Key not found in environment variables.");
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export const generateGeminiResponse = async (
  prompt: string,
  context: string = "Ты полезный ИИ-помощник, ведущий себя как пользователь Discord по имени Клайд. Отвечай на русском языке. Будь краток и дружелюбен."
): Promise<string> => {
  const client = getClient();
  if (!client) return "Ошибка: API ключ не настроен.";

  try {
    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction: context,
      },
    });
    
    return response.text || "У меня нет слов.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Извините, произошла ошибка подключения к мейнфрейму.";
  }
};