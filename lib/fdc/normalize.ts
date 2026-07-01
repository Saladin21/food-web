/**
 * Normalize FDC nutrients to our canonical NutritionValues (per 100g).
 *
 * Handles both search-endpoint format:
 *   { nutrientId: 1008, value: 52 }
 * and detail-endpoint format:
 *   { nutrient: { id: 1008 }, amount: 52 }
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

/**
 * Extract nutrient ID and numeric value from either search or detail format.
 */
function extractNutrientIdAndValue(
  n: FdcNutrient
): { id: number; value: number | null } | null {
  // Search format: { nutrientId: 1008, value: 52 }
  if ("nutrientId" in n && typeof n.nutrientId === "number") {
    return {
      id: n.nutrientId,
      value: (n as { value: number | null }).value ?? null,
    };
  }

  // Detail format: { nutrient: { id: 1008 }, amount: 52 }
  if ("nutrient" in n && n.nutrient && typeof n.nutrient.id === "number") {
    return {
      id: n.nutrient.id,
      value: (n as { amount: number | null }).amount ?? null,
    };
  }

  return null;
}

function findNutrient(
  nutrients: FdcNutrient[] | undefined,
  ids: number[]
): number | null {
  if (!nutrients) return null;
  for (const id of ids) {
    for (const n of nutrients) {
      const extracted = extractNutrientIdAndValue(n);
      if (extracted && extracted.id === id && extracted.value !== null) {
        return extracted.value;
      }
    }
  }
  return null;
}

/** Normalize an FDC food item into NutritionValues (per 100g). */
export function normalizeFdcNutrients(
  food: Pick<FdcFoodItem, "foodNutrients">
): NutritionValues {
  const nutrients = food.foodNutrients as FdcNutrient[] | undefined;
  const result = getDefaultNutritionValues();

  for (const [key, ids] of Object.entries(NUTRIENT_MAP)) {
    const value = findNutrient(nutrients, ids);
    if (value !== null) {
      (result as Record<string, number | null>)[key] = value;
    }
  }

  return result;
}
