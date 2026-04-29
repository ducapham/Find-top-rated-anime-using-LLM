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

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Function to get user input
function askQuestion(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

// Fetch anime data from AniList API using GraphQL
async function fetchAnimeBySeasonAndYear(season, year) {
  const query = `
    query ($season: MediaSeason, $year: Int, $page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(season: $season, seasonYear: $year, type: ANIME, sort: POPULARITY_DESC) {
          id
          title {
            romaji
            english
          }
          averageScore
          popularity
          genres
          episodes
          format
        }
      }
    }
  `;

  const variables = {
    season: season,
    year: year,
    page: 1,
    perPage: 50,
  };

  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: query,
      variables: variables,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch anime data: ${response.status}`);
  }

  const data = await response.json();
  return data.data.Page.media;
}

// Get top N highest rated anime from the list
function getTopRatedAnime(animeList, topN) {
  const validAnime = animeList.filter(anime => anime.averageScore);

  return validAnime
    .sort((a, b) => b.averageScore - a.averageScore)
    .slice(0, topN)
    .map(anime => ({
      title: anime.title.english || anime.title.romaji,
      score: anime.averageScore,
      popularity: anime.popularity,
      genres: anime.genres,
      episodes: anime.episodes,
      format: anime.format,
    }));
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

// Main program
async function main() {
  try {
    console.log("Welcome to the Anime Season Top Rated Finder!");
    console.log("This tool finds the highest rated anime using the AniList API.\n");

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
  } catch (error) {
    console.error(`Error: ${error.message}`);
  } finally {
    rl.close();
  }
}

// Run the program
main();
