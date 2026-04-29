const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 60000; // 60s base — ensures free tier per-minute window resets
const MAX_CANDIDATES = 10; // cap to reduce token usage on free tier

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

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message = errorBody?.error?.message || "Unknown error";
    const status = errorBody?.error?.status || "";

    if (response.status === 429) {
      if (status === "RESOURCE_EXHAUSTED" && message.toLowerCase().includes("quota")) {
        throw new Error(`Daily quota exceeded. Try again tomorrow or check https://aistudio.google.com/apikey for usage.\nDetails: ${message}`);
      }

      if (attempt <= MAX_RETRIES) {
        // Respect Gemini's suggested retryDelay if provided
        const retryDelaySec = errorBody?.error?.details
          ?.find(d => d.retryDelay)
          ?.retryDelay?.replace("s", "");
        const waitMs = retryDelaySec ? parseInt(retryDelaySec) * 1000 : RETRY_BASE_DELAY_MS * attempt;
        console.log(`Rate limited. Waiting ${waitMs / 1000}s before retry... (attempt ${attempt}/${MAX_RETRIES})`);
        await sleep(waitMs);
        return callGeminiApi(endpoint, body, attempt + 1);
      }
    }

    throw new Error(`Gemini API error ${response.status}: ${message}`);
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

  // Send only title and genres — minimal payload to stay within free tier limits
  const candidates = animeList.slice(0, MAX_CANDIDATES).map((a, i) => ({
    rank: i + 1,
    title: a.title,
    genres: a.genres,
  }));

  const promptText =
    `User taste: "${userTaste}"\n` +
    `Anime list:\n${candidates.map(a => `${a.rank}. ${a.title} [${a.genres.join(", ")}]`).join("\n")}\n\n` +
    `Re-rank these based on the user's taste. ` +
    `Reply with JSON only: {"recommendations":[{"rank":1,"title":"...","reason":"...","confidence":0.9}]}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: promptText }] }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: "application/json",
      maxOutputTokens: 1024,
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
