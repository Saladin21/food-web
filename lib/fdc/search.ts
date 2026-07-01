/**
 * Search and best-match logic for USDA FDC.
 * Prioritises non-branded generic foods using a small ranking system.
 */
import { searchFdcFoods, getFdcFoodDetails } from "./client";
import { normalizeFdcNutrients } from "./normalize";
import type { FdcMatch } from "@/lib/types";

/**
 * Search for a food and return the best non-branded match.
 * Falls back to the top generic result or null if nothing found.
 */
export async function findBestFdcMatch(
  query: string
): Promise<FdcMatch | null> {
  const results = await searchFdcFoods(query, { pageSize: 10 });

  if (!results.foods || results.foods.length === 0) {
    return null;
  }

  // Rank: lower score = better match
  const ranked = results.foods
    .map((food) => {
      let score = 0;

      // Strongly prefer non-branded
      if (food.dataType === "Foundation") score -= 30;
      else if (food.dataType === "SR Legacy") score -= 20;
      else if (food.dataType === "Survey (FNDDS)") score -= 10;
      else if (food.dataType === "Branded") score += 50;

      // Prefer exact-ish matches in description
      const desc = food.description.toLowerCase();
      const q = query.toLowerCase();
      if (desc === q) score -= 20;
      else if (desc.startsWith(q) || desc.includes(q)) score -= 10;

      // Prefer shorter descriptions (more generic)
      score += food.description.length * 0.01;

      // Penalise branded-specific keywords
      const brandedWords = [
        "mcdonald",
        "burger king",
        "wendy",
        "kfc",
        "taco bell",
        "starbucks",
        "subway",
        "dunkin",
        "pizza hut",
        "domino",
        "kraft",
        "nestle",
        "pepsi",
        "coca-cola",
      ];
      for (const word of brandedWords) {
        if (desc.includes(word)) score += 20;
      }

      return { food, score };
    })
    .sort((a, b) => a.score - b.score);

  const best = ranked[0];
  if (!best) return null;

  // Fetch details for full nutrient info
  const details = await getFdcFoodDetails(best.food.fdcId);
  const nutrientsPer100g = normalizeFdcNutrients(details);

  return {
    fdcId: best.food.fdcId,
    description: best.food.description,
    dataType: best.food.dataType,
    brandName: best.food.brandName,
    rankScore: best.score,
    nutrientsPer100g,
    nutritionAvailable: true,
  };
}
