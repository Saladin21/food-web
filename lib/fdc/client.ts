/**
 * Low-level USDA FoodData Central (FDC) API client.
 * Docs: https://fdc.nal.usda.gov/api-guide.html
 */
import { getFdaBaseUrl, getFdaApiKey } from "@/lib/env";

export interface FdcSearchResponse {
  foods: FdcFoodItem[];
  totalHits: number;
  currentPage: number;
  totalPages: number;
}

export interface FdcFoodItem {
  fdcId: number;
  description: string;
  dataType: string;
  brandName?: string;
  brandOwner?: string;
  gtinUpc?: string;
  foodNutrients?: FdcNutrient[];
  foodCategory?: string;
  /** Present in detail endpoint */
  foodPortions?: FdcFoodPortion[];
  servingSize?: number;
  servingSizeUnit?: string;
}

/** Search-endpoint nutrient shape: { nutrientId, value } */
export interface FdcSearchNutrient {
  nutrientId: number;
  nutrientName: string;
  value: number | null;
  unitName: string;
  rank?: number;
}

/** Detail-endpoint nutrient shape: { nutrient: { id, ... }, amount } */
export interface FdcDetailNutrient {
  nutrient: {
    id: number;
    name?: string;
    unitName?: string;
  };
  amount: number | null;
}

/** Union of both formats normalise.ts handles */
export type FdcNutrient = FdcSearchNutrient | FdcDetailNutrient;

export interface FdcFoodPortion {
  gramWeight: number;
  amount: number;
  modifier: string;
}

/** Search FDC for foods. Excludes Branded by default. */
export async function searchFdcFoods(
  query: string,
  options?: {
    dataTypes?: Array<"Foundation" | "SR Legacy" | "Survey (FNDDS)" | "Branded">;
    pageSize?: number;
    pageNumber?: number;
  }
): Promise<FdcSearchResponse> {
  const dataTypes = options?.dataTypes ?? [
    "Foundation",
    "SR Legacy",
    "Survey (FNDDS)",
  ];
  const pageSize = options?.pageSize ?? 25;
  const pageNumber = options?.pageNumber ?? 1;

  const baseUrl = getFdaBaseUrl();
  const apiKey = getFdaApiKey();

  const url = `${baseUrl}/foods/search?api_key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      dataType: dataTypes,
      pageSize,
      pageNumber,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `FDC search failed (${res.status}): ${body || res.statusText}`
    );
  }

  const json: FdcSearchResponse = await res.json();
  return json;
}

/** Get full food details including all nutrients and portions. */
export async function getFdcFoodDetails(
  fdcId: number
): Promise<FdcFoodItem> {
  const baseUrl = getFdaBaseUrl();
  const apiKey = getFdaApiKey();

  const url = `${baseUrl}/food/${fdcId}?api_key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url);

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `FDC detail fetch failed (${res.status}): ${body || res.statusText}`
    );
  }

  const json: FdcFoodItem = await res.json();
  return json;
}
