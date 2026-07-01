import { NextRequest, NextResponse } from "next/server";
import { analyzeFoodImage } from "@/lib/mimo/vision";
import { findBestFdcMatch } from "@/lib/fdc/search";
import { scaleNutrition } from "@/lib/nutrition/scale";
import { computeDailyValuePercent } from "@/lib/nutrition/constants";
import { sanitizeError, ValidationError, MimoApiError, FdcApiError } from "@/lib/errors";
import type {
  FoodState,
  FoodAnalysis,
  FdcMatch,
  NutritionLabel,
  PortionInfo,
  AnalyzeFoodResponse,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    // 1. Parse multipart form data
    const formData = await request.formData();
    const imageFile = formData.get("image");

    if (!imageFile || !(imageFile instanceof File)) {
      throw new ValidationError("No image file provided. Please upload a food photo.");
    }

    // Validate file type
    if (!imageFile.type.startsWith("image/")) {
      throw new ValidationError("Uploaded file must be an image.");
    }

    // Validate file size (max 10MB)
    if (imageFile.size > 10 * 1024 * 1024) {
      throw new ValidationError("Image too large. Maximum size is 10MB.");
    }

    // 2. Convert file to base64 data URI
    const dataUri = await fileToDataUri(imageFile);

    // 3. Analyze with Mimo vision
    let analysis: FoodAnalysis;
    try {
      analysis = await analyzeFoodImage(dataUri);
    } catch {
      throw new MimoApiError(
        "Could not identify the food in your image. Please try a clearer photo or describe the food."
      );
    }

    // 4. Search FDC for best match
    let fdcMatch: FdcMatch | null;
    try {
      fdcMatch = await findBestFdcMatch(analysis.foodName);
    } catch {
      throw new FdcApiError(
        "Could not look up nutrition data. Please try again."
      );
    }

    if (!fdcMatch) {
      // No FDC match — use default empty nutrition values
      fdcMatch = {
        fdcId: 0,
        description: analysis.foodName,
        dataType: "Unknown",
        rankScore: 0,
        nutrientsPer100g: {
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
        },
      };
    }

    // 5. Determine portion grams
    const portionGrams =
      analysis.estimatedPortion.grams ??
      100; // Default 100g if no gram estimate

    const basePer100g = fdcMatch.nutrientsPer100g;

    // 6. Scale nutrition to portion
    const scaledNutrients = scaleNutrition(basePer100g, portionGrams);
    const dailyValuePercent = computeDailyValuePercent(scaledNutrients);

    // 7. Build PortionInfo
    const currentPortion: PortionInfo = {
      amount: analysis.estimatedPortion.amount,
      unit: analysis.estimatedPortion.unit,
      grams: portionGrams,
      ambiguous: false,
      raw: `${analysis.estimatedPortion.amount} ${analysis.estimatedPortion.unit}`,
    };

    // 8. Build NutritionLabel
    const nutritionLabel: NutritionLabel = {
      foodName: analysis.foodName,
      servingSize: `${currentPortion.amount} ${currentPortion.unit}${portionGrams ? ` (${portionGrams}g)` : ""}`,
      servingGrams: portionGrams,
      nutrients: scaledNutrients,
      dailyValuePercent,
      calories: scaledNutrients.calories,
      servings: 1,
    };

    // 9. Build full FoodState
    const foodState: FoodState = {
      analysis,
      fdcMatch,
      baseNutritionPer100g: basePer100g,
      currentPortion,
      nutritionLabel,
    };

    // 10. Return response
    const response: AnalyzeFoodResponse = {
      foodState,
      disclaimer:
        "Nutrition values are approximate estimates based on USDA reference data. " +
        "Portion sizes are estimated from the image and may not be precise. " +
        "This information is not medical advice.",
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = sanitizeError(err);
    const status =
      err instanceof ValidationError
        ? 400
        : err instanceof MimoApiError
          ? 502
          : err instanceof FdcApiError
            ? 502
            : 500;

    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * Convert a File to a base64 data URI string.
 */
async function fileToDataUri(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");
  return `data:${file.type};base64,${base64}`;
}
