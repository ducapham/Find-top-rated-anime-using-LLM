/**
 * Anime Season Top Rated Finder
 *
 * This program uses the AniList GraphQL API to find the highest rated anime
 * from a specific season and year. The user inputs a year, season (e.g., WINTER, SPRING),
 * and how many top anime they want to see. The program fetches anime data and displays
 * the top N highest rated anime with their scores, popularity, and genres.
 * Uses two different types of data: anime metadata (titles, scores, popularity)
 * and genre information for each anime.
 */

import * as readline from "readline";
import { fetchAnimeBySeasonAndYear, getTopRatedAnime } from "./anilist_client.js";
import { getGeminiRecommendations, isGeminiConfigured } from "./gemini_recommender.js";

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Function to get user input
function askQuestion(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

// Display results
function displayResults(season, year, topAnime, topN) {
  console.log("\n" + "=".repeat(90));
  console.log(`TOP ${topN} HIGHEST RATED ANIME - ${season} ${year}`);
  console.log("=".repeat(90) + "\n");

  if (topAnime.length === 0) {
    console.log("No anime found with scores for this season.");
    return;
  }

  for (let i = 0; i < topAnime.length; i++) {
    const anime = topAnime[i];
    console.log(`${i + 1}. ${anime.title}`);
    console.log(`   Score: ${anime.score}/100`);
    console.log(`   Popularity: ${anime.popularity.toLocaleString()}`);
    console.log(`   Genres: ${anime.genres.join(", ")}`);
    console.log(`   Format: ${anime.format} | Episodes: ${anime.episodes || "N/A"}`);
    console.log();
  }

  console.log("=".repeat(90) + "\n");
}

function displayAiRecommendations(aiResult, fallbackTopAnime) {
  console.log("AI-POWERED RECOMMENDATIONS");
  console.log("-".repeat(90));

  if (!aiResult || !Array.isArray(aiResult.recommendations) || aiResult.recommendations.length === 0) {
    console.log("No AI recommendations returned. Using score-based ranking.\n");
    return;
  }

  for (const rec of aiResult.recommendations) {
    const matchingAnime = fallbackTopAnime.find(a => a.title === rec.title);
    const scoreText = matchingAnime ? `${matchingAnime.score}/100` : "N/A";
    const confidenceText = typeof rec.confidence === "number" ? rec.confidence.toFixed(2) : "N/A";

    console.log(`${rec.rank || "?"}. ${rec.title}`);
    console.log(`   Why: ${rec.reason || "No reason provided."}`);
    console.log(`   Confidence: ${confidenceText} | Score: ${scoreText}`);
    console.log();
  }
}

// Main program
async function main() {
  try {
    console.log("Welcome to the Anime Season Top Rated Finder!");
    console.log("This tool finds the highest rated anime using the AniList API.");
    console.log("Optional: add Gemini AI re-ranking with your personal taste.\n");

    // Get user input for year
    const yearInput = await askQuestion("Enter a year (e.g., 2023, 2024): ");
    const year = parseInt(yearInput.trim());

    if (isNaN(year) || year < 1940 || year > 2030) {
      throw new Error("Invalid year. Please enter a year between 1940 and 2030.");
    }

    // Get user input for season
    const seasonInput = await askQuestion("Enter a season (WINTER, SPRING, SUMMER, FALL): ");
    const season = seasonInput.trim().toUpperCase();

    if (!["WINTER", "SPRING", "SUMMER", "FALL"].includes(season)) {
      throw new Error("Invalid season. Please enter WINTER, SPRING, SUMMER, or FALL.");
    }

    // Get user input for how many top anime to show
    const topNInput = await askQuestion("How many top anime do you want to see? (e.g., 5, 10, 20): ");
    const topN = parseInt(topNInput.trim());

    if (isNaN(topN) || topN < 1 || topN > 50) {
      throw new Error("Invalid number. Please enter a number between 1 and 50.");
    }

    console.log(`\nFetching anime data for ${season} ${year}...`);
    const seasonData = await fetchAnimeBySeasonAndYear(season, year);

    console.log("Finding top rated anime...");
    const topAnime = getTopRatedAnime(seasonData, topN);

    displayResults(season, year, topAnime, topN);

    const useAiInput = await askQuestion("Use Gemini AI to personalize this list? (y/n): ");
    const useAi = useAiInput.trim().toLowerCase() === "y";

    if (useAi) {
      if (!isGeminiConfigured()) {
        console.log("GEMINI_API_KEY is not set. Falling back to score-based mode.");
      }

      const userTaste = await askQuestion("Describe your anime taste in one sentence: ");

      try {
        const aiResult = await getGeminiRecommendations(userTaste.trim(), topAnime);
        console.log();
        displayAiRecommendations(aiResult, topAnime);

        if (aiResult.source !== "gemini") {
          console.log("Tip: set GEMINI_API_KEY to enable real AI responses.");
        }
      } catch (aiError) {
        console.error(`Gemini error: ${aiError.message}`);
        console.log("Showing score-based ranking only.");
      }
    } else {
      console.log("Skipped AI personalization.");
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
  } finally {
    rl.close();
  }
}

// Run the program
main();
