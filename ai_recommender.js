import Groq from "groq-sdk";

// llama-3.1-8b-instant: fastest, lowest token cost on Groq free tier
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const MAX_CANDIDATES = 10;

export function isAiConfigured() {
  return Boolean(process.env.GROQ_API_KEY);
}

// Ask Groq LLM to re-rank candidates based on user preferences.
// Uses only the provided anime list to reduce hallucinations.
export async function getAiRecommendations(userTaste, animeList) {
  if (!process.env.GROQ_API_KEY) {
    return {
      source: "local",
      recommendations: animeList.map((anime, index) => ({
        rank: index + 1,
        title: anime.title,
        reason: "GROQ_API_KEY not set. Showing score-based ranking.",
        confidence: 0.5,
      })),
    };
  }

  const client = new Groq({ apiKey: process.env.GROQ_API_KEY });

  const candidates = animeList
    .slice(0, MAX_CANDIDATES)
    .map((a, i) => `${i + 1}. ${a.title} [${a.genres.join(", ")}]`)
    .join("\n");

  const promptText =
    `User taste: "${userTaste}"\n\n` +
    `Anime list:\n${candidates}\n\n` +
    `Re-rank these based on the user's taste. ` +
    `Reply with JSON only: {"recommendations":[{"rank":1,"title":"...","reason":"...","confidence":0.9}]}`;

  const response = await client.chat.completions.create({
    model: GROQ_MODEL,
    messages: [{ role: "user", content: promptText }],
    temperature: 0.3,
    max_tokens: 1024,
    response_format: { type: "json_object" },
  });

  const text = response.choices[0]?.message?.content;
  if (!text) {
    throw new Error("Groq returned an empty response.");
  }

  const parsed = JSON.parse(text);
  return {
    source: "groq",
    recommendations: parsed.recommendations || [],
  };
}
