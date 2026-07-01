/**
 * Mimo vision analysis — identifies a single primary food and estimates portion.
 */
import { z } from "zod";
import { mimoCompletion } from "./client";
import { getMimoVisionModel } from "@/lib/env";
import type { FoodAnalysis } from "@/lib/types";

const visionResponseSchema = z.object({
  foodName: z.string().min(1),
  estimatedPortion: z.object({
    amount: z.number().positive(),
    unit: z.string().min(1),
    grams: z.number().nullable().optional(),
    confidence: z.enum(["low", "medium", "high"]),
  }),
  reasoning: z.string().optional().default(""),
});

const VISION_SYSTEM_PROMPT = `You are a food identification assistant. Given a food image, identify the single primary food shown.

Respond with JSON only (no markdown, no code fences) in this exact shape:
{
  "foodName": "short generic food name, e.g. 'grilled chicken breast'",
  "estimatedPortion": {
    "amount": <number>,
    "unit": "<unit like piece, cup, slice, bowl, oz, g>",
    "grams": <number or null — your best gram estimate if possible>,
    "confidence": "low" | "medium" | "high"
  },
  "reasoning": "brief explanation of what you see"
}

Rules:
- Identify ONE primary food only.
- Use generic food names, not branded or restaurant-specific.
- Do NOT calculate nutrition — just identify and estimate portion.
- If you can estimate grams from visual cues, do so. Otherwise set grams to null.
- Be honest about confidence.`;

/**
 * Analyze a food image using the Mimo vision model.
 * @param imageDataUri  Base64 data URI of the image (e.g. "data:image/jpeg;base64,...")
 */
export async function analyzeFoodImage(
  imageDataUri: string
): Promise<FoodAnalysis> {
  const model = getMimoVisionModel();

  const response = await mimoCompletion({
    model,
    messages: [
      { role: "system", content: VISION_SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Identify the primary food in this image and estimate the portion:",
          },
          { type: "image_url", image_url: { url: imageDataUri } },
        ],
      },
    ],
    temperature: 0.2,
    max_completion_tokens: 800,
    response_format: { type: "json_object" },
  });

  const content = response.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Mimo vision returned empty response");
  }

  // Attempt to parse JSON from the response (it may be wrapped in markdown)
  const jsonStr = extractJson(content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      `Mimo vision returned invalid JSON: ${content.slice(0, 200)}`
    );
  }

  const result = visionResponseSchema.parse(parsed);

  return {
    foodName: result.foodName,
    estimatedPortion: {
      amount: result.estimatedPortion.amount,
      unit: result.estimatedPortion.unit,
      grams: result.estimatedPortion.grams ?? null,
      confidence: result.estimatedPortion.confidence,
    },
    reasoning: result.reasoning ?? "",
  };
}

/** Extract JSON from a string that may contain markdown fences or other wrapping. */
function extractJson(text: string): string {
  // Try to find content between ```json and ``` markers
  const jsonMatch = text.match(/```(?:json)?\s*\n([\s\S]*?)```/);
  if (jsonMatch) return jsonMatch[1].trim();

  // Try to find a JSON object directly
  const objMatch = text.match(/\{[\s\S]*\}/);
  if (objMatch) return objMatch[0];

  return text.trim();
}
