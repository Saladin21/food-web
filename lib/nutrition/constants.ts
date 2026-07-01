/**
 * Daily Value (DV) reference values for adults based on a 2000 kcal diet.
 * Used to compute %DV on the nutrition label.
 * Sources: FDA 2020 update, USDA Dietary Guidelines.
 *
 * Only fields we track that have established DVs are included.
 */
import type { DailyValuePercent, NutritionValues } from "@/lib/types";

export const DAILY_VALUES: Record<string, { dv: number; unit: string }> = {
  totalFat: { dv: 78, unit: "g" },
  saturatedFat: { dv: 20, unit: "g" },
  cholesterol: { dv: 300, unit: "mg" },
  sodium: { dv: 2300, unit: "mg" },
  carbs: { dv: 275, unit: "g" },
  fiber: { dv: 28, unit: "g" },
  addedSugars: { dv: 50, unit: "g" },
  protein: { dv: 50, unit: "g" },
  vitaminD: { dv: 20, unit: "µg" },
  calcium: { dv: 1300, unit: "mg" },
  iron: { dv: 18, unit: "mg" },
  potassium: { dv: 4700, unit: "mg" },
};

/** Compute %DV for each nutrient that has a defined DV. */
export function computeDailyValuePercent(
  nutrients: NutritionValues
): DailyValuePercent {
  const compute = (
    key: keyof NutritionValues,
    dv: number
  ): number | null => {
    const val = nutrients[key];
    if (val === null || val === undefined) return null;
    // Ensure DV and value are in same unit (they are per our schema above)
    return Math.round((val / dv) * 100);
  };

  return {
    totalFat: compute("totalFat", DAILY_VALUES.totalFat.dv),
    saturatedFat: compute("saturatedFat", DAILY_VALUES.saturatedFat.dv),
    cholesterol: compute("cholesterol", DAILY_VALUES.cholesterol.dv),
    sodium: compute("sodium", DAILY_VALUES.sodium.dv),
    carbs: compute("carbs", DAILY_VALUES.carbs.dv),
    fiber: compute("fiber", DAILY_VALUES.fiber.dv),
    addedSugars: compute("addedSugars", DAILY_VALUES.addedSugars.dv),
    protein: compute("protein", DAILY_VALUES.protein.dv),
    vitaminD: compute("vitaminD", DAILY_VALUES.vitaminD.dv),
    calcium: compute("calcium", DAILY_VALUES.calcium.dv),
    iron: compute("iron", DAILY_VALUES.iron.dv),
    potassium: compute("potassium", DAILY_VALUES.potassium.dv),
  };
}
