/**
 * Scale nutrition values from per-100g to a specific gram amount.
 * Preserves null (unknown) values — does not nullify known ones.
 */
import type { NutritionValues } from "@/lib/types";
import { getDefaultNutritionValues } from "@/lib/types";

/**
 * Scale base NutritionValues (per 100g) to `grams` amount.
 * Returns a new NutritionValues object.
 */
export function scaleNutrition(
  base: NutritionValues,
  grams: number
): NutritionValues {
  if (grams <= 0 || !Number.isFinite(grams)) {
    return getDefaultNutritionValues();
  }

  const factor = grams / 100;

  const result: NutritionValues = getDefaultNutritionValues();

  for (const key of Object.keys(base) as Array<keyof NutritionValues>) {
    const val = base[key];
    if (val !== null) {
      result[key] = roundToTenths(val * factor);
    }
    // null stays null
  }

  return result;
}

/** Round to 1 decimal place for display cleanliness */
function roundToTenths(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Common gram weights for estimation.
 * Used when a portion description (e.g. "1 cup") is ambiguous.
 */
export const COMMON_GRAM_WEIGHTS: Record<string, number | null> = {
  cup: null, // varies by food
  bowl: null, // varies by food
  slice: null, // varies by food
  piece: null, // varies by food
  serving: null, // same as current portion
  plate: null, // varies
  handful: 30, // rough estimate
  tablespoon: 15,
  teaspoon: 5,
  ml: 1, // 1g = 1ml for water density, but use as rough
  l: 1000,
};
