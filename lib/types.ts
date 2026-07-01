/*
 * Shared types for the Food Web MVP.
 *
 * These types are used by both frontend and backend. Frontend components read
 * from the nested `nutrients` and `dailyValuePercent` objects returned by the
 * backend and flatten them for display.
 */

export type PortionConfidence = "low" | "medium" | "high";

export type PortionInfo = {
  amount: number;
  unit: string;
  grams: number | null;
  ambiguous: boolean;
  raw?: string;
  clarification?: string;
  /** Set when user says "N servings" — portion multiplier vs absolute weight. */
  servings?: number;
};

export type FoodAnalysis = {
  foodName: string;
  estimatedPortion: {
    amount: number;
    unit: string;
    grams: number | null;
    confidence: PortionConfidence;
  };
  reasoning?: string;
};

export type NutritionValues = {
  calories: number | null;
  protein: number | null;
  totalFat: number | null;
  carbs: number | null;
  fiber: number | null;
  calcium: number | null;
  iron: number | null;
  potassium: number | null;
  sodium: number | null;
  vitaminD: number | null;
  addedSugars: number | null;
  cholesterol: number | null;
  transFat: number | null;
  saturatedFat: number | null;
  totalSugars: number | null;
};

export function getDefaultNutritionValues(): NutritionValues {
  return {
    calories: null,
    protein: null,
    totalFat: null,
    carbs: null,
    fiber: null,
    calcium: null,
    iron: null,
    potassium: null,
    sodium: null,
    vitaminD: null,
    addedSugars: null,
    cholesterol: null,
    transFat: null,
    saturatedFat: null,
    totalSugars: null,
  };
}

export type DailyValuePercent = {
  totalFat: number | null;
  saturatedFat: number | null;
  cholesterol: number | null;
  sodium: number | null;
  carbs: number | null;
  fiber: number | null;
  addedSugars: number | null;
  protein: number | null;
  vitaminD: number | null;
  calcium: number | null;
  iron: number | null;
  potassium: number | null;
};

export type FdcMatch = {
  fdcId: number;
  description: string;
  dataType?: string;
  brandName?: string;
  rankScore?: number;
  nutrientsPer100g: NutritionValues;
  /** False when no FDC match was found — nutrition values are all null. */
  nutritionAvailable: boolean;
};

export type NutritionLabel = {
  foodName: string;
  servingSize: string;
  servingGrams: number;
  nutrients: NutritionValues;
  dailyValuePercent: DailyValuePercent;
  calories: number | null;
  servings: number;
};

export type FoodState = {
  analysis: FoodAnalysis;
  fdcMatch: FdcMatch;
  baseNutritionPer100g: NutritionValues;
  currentPortion: PortionInfo;
  nutritionLabel: NutritionLabel;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AnalyzeFoodResponse = {
  foodState: FoodState;
  disclaimer: string;
};

export type TextDeltaEvent = {
  type: "text_delta";
  text: string;
};

export type StatePatchEvent = {
  type: "state_patch";
  patch: Partial<FoodState>;
};

export type ErrorEvent = {
  type: "error";
  message: string;
};

export type DoneEvent = {
  type: "done";
};

export type StreamEvent =
  | TextDeltaEvent
  | StatePatchEvent
  | ErrorEvent
  | DoneEvent;

/* Backwards-compatible alias used by some frontend code */
export type ChatStreamEvent = StreamEvent;
