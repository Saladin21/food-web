/**
 * Normalize FDC nutrients to our canonical NutritionValues (per 100g).
 *
 * Nutrient ID mappings from USDA FDC:
 *   1008  Energy (calories)           — kcal
 *   1003  Protein                     — g
 *   1004  Total lipid (fat)           — g
 *   1005  Carbohydrate, by difference — g
 *   1079  Fiber, total dietary        — g
 *   1087  Calcium                     — mg
 *   1089  Iron                        — mg
 *   1092  Potassium                   — mg
 *   1093  Sodium                      — mg
 *   1114  Vitamin D                   — µg
 *   1235  Sugars, added               — g
 *   1253  Cholesterol                 — mg
 *   1257  Fatty acids, total trans    — g
 *   1258  Fatty acids, total saturated— g
 *   2000  Sugars, total               — g
 *   1063  Sugars, total NLEA          — g (fallback for 2000)
 */
import type { NutritionValues } from "@/lib/types";
import { getDefaultNutritionValues } from "@/lib/types";
import type { FdcFoodItem, FdcNutrient } from "./client";

const NUTRIENT_MAP: Record<keyof NutritionValues, number[]> = {
  calories: [1008],
  protein: [1003],
  totalFat: [1004],
  carbs: [1005],
  fiber: [1079],
  calcium: [1087],
  iron: [1089],
  potassium: [1092],
  sodium: [1093],
  vitaminD: [1114],
  addedSugars: [1235],
  cholesterol: [1253],
  transFat: [1257],
  saturatedFat: [1258],
  totalSugars: [2000, 1063], // 2000 preferred, 1063 fallback
};

function findNutrient(
  nutrients: FdcNutrient[] | undefined,
  ids: number[]
): number | null {
  if (!nutrients) return null;
  for (const id of ids) {
    const found = nutrients.find((n) => n.nutrientId === id);
    if (found !== undefined && found.value !== null && found.value !== undefined) {
      return found.value;
    }
  }
  return null;
}

/** Normalize an FDC food item into NutritionValues (per 100g). */
export function normalizeFdcNutrients(
  food: Pick<FdcFoodItem, "foodNutrients">
): NutritionValues {
  const nutrients = food.foodNutrients;
  const result = getDefaultNutritionValues();

  for (const [key, ids] of Object.entries(NUTRIENT_MAP)) {
    const value = findNutrient(nutrients, ids);
    if (value !== null) {
      (result as Record<string, number | null>)[key] = value;
    }
  }

  return result;
}
