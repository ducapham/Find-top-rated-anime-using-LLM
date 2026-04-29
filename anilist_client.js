// Fetch anime data from AniList API using GraphQL.
export async function fetchAnimeBySeasonAndYear(season, year) {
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

// Get top N highest rated anime from the list.
export function getTopRatedAnime(animeList, topN) {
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
