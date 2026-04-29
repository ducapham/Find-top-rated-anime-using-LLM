const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 15000; // 15s base — free tier resets per minute

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

async function callGeminiApi(endpoint, body, attempt = 1) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (response.status === 429 && attempt <= MAX_RETRIES) {
    const waitMs = RETRY_BASE_DELAY_MS * attempt;
    console.log(`Rate limited by Gemini. Retrying in ${waitMs / 1000}s... (attempt ${attempt}/${MAX_RETRIES})`);
    await sleep(waitMs);
    return callGeminiApi(endpoint, body, attempt + 1);
  }

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  return response;
}

// Ask Gemini to re-rank candidates based on user preferences.
// This uses only the provided anime list to reduce hallucinations.
export async function getGeminiRecommendations(userTaste, animeList) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return {
      source: "local",
      recommendations: animeList.map((anime, index) => ({
        rank: index + 1,
        title: anime.title,
        reason: "Gemini API key not set. Showing score-based ranking.",
        confidence: 0.5,
      })),
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  const prompt = {
    instructions:
      "You are an anime recommendation assistant. Use only provided candidate data. If information is missing, explicitly say so.",
    userTaste,
    candidates: animeList,
    outputFormat: {
      recommendations: [
        {
          rank: "number",
          title: "string",
          reason: "string",
          confidence: "number 0-1",
        },
      ],
    },
  };

  const body = {
    contents: [
      {
        role: "user",
        parts: [{ text: JSON.stringify(prompt) }],
      },
    ],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: "application/json",
    },
  };

  const response = await callGeminiApi(endpoint, body);
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = JSON.parse(text);
  return {
    source: "gemini",
    recommendations: parsed.recommendations || [],
  };
}
