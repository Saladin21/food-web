import { NextRequest } from "next/server";
import { streamChatResponse } from "@/lib/mimo/chat";
import { parsePortion } from "@/lib/portion/parser";
import { scaleNutrition } from "@/lib/nutrition/scale";
import { computeDailyValuePercent } from "@/lib/nutrition/constants";
import { sanitizeError, ValidationError } from "@/lib/errors";
import type {
  FoodState,
  PortionInfo,
  StreamEvent,
} from "@/lib/types";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ──────────────────────────────────────────────
// Zod schemas for request validation
// ──────────────────────────────────────────────

/** Nullable numeric value that must be number or null (never string/boolean). */
const nullableNum = z.union([z.number(), z.null()]);

/** Validates NutritionValues shape — all fields nullable number. */
const nutritionValuesSchema = z.object({
  calories: nullableNum,
  protein: nullableNum,
  totalFat: nullableNum,
  carbs: nullableNum,
  fiber: nullableNum,
  calcium: nullableNum,
  iron: nullableNum,
  potassium: nullableNum,
  sodium: nullableNum,
  vitaminD: nullableNum,
  addedSugars: nullableNum,
  cholesterol: nullableNum,
  transFat: nullableNum,
  saturatedFat: nullableNum,
  totalSugars: nullableNum,
});

/** Minimal foodState validation — enough to safely recalculate and prompt. */
const foodStateSchema = z.object({
  analysis: z.object({
    foodName: z.string().min(1),
    estimatedPortion: z.object({
      amount: z.number(),
      unit: z.string().min(1),
      grams: nullableNum,
      confidence: z.enum(["low", "medium", "high"]),
    }),
    reasoning: z.string().optional(),
  }),
  fdcMatch: z.object({
    fdcId: z.number(),
    description: z.string().min(1),
    dataType: z.string().optional(),
    nutrientsPer100g: nutritionValuesSchema,
    nutritionAvailable: z.boolean().optional(),
  }),
  baseNutritionPer100g: nutritionValuesSchema,
  currentPortion: z.object({
    amount: z.number(),
    unit: z.string().min(1),
    grams: nullableNum,
    ambiguous: z.boolean(),
  }),
  nutritionLabel: z.object({
    foodName: z.string().min(1),
    servingSize: z.string(),
    servingGrams: z.number(),
    nutrients: nutritionValuesSchema,
    dailyValuePercent: z.object({
      totalFat: nullableNum,
      saturatedFat: nullableNum,
      cholesterol: nullableNum,
      sodium: nullableNum,
      carbs: nullableNum,
      fiber: nullableNum,
      addedSugars: nullableNum,
      protein: nullableNum,
      vitaminD: nullableNum,
      calcium: nullableNum,
      iron: nullableNum,
      potassium: nullableNum,
    }),
    calories: nullableNum,
    servings: z.number(),
  }),
});

/** Only user/assistant messages accepted from client; system messages are server-only. */
const chatRequestSchema = z.object({
  foodState: foodStateSchema,
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1),
      })
    )
    .min(1),
});

// ──────────────────────────────────────────────
// Route handler
// ──────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate request
    const body = await request.json().catch(() => {
      throw new ValidationError("Invalid JSON body.");
    });

    const parsed = chatRequestSchema.parse(body);
    const { messages } = parsed;
    const foodState = parsed.foodState as unknown as FoodState;

    // 2. Get latest user message
    const latestUserMsg = [...messages]
      .reverse()
      .find((m) => m.role === "user");
    if (!latestUserMsg) {
      throw new ValidationError("No user message found.");
    }

    const userText = latestUserMsg.content.trim();

    // 3. Try to parse as a portion correction
    const portionUpdate = parsePortion(
      userText,
      foodState.currentPortion.grams
    );

    // 3a. If ambiguous (cup/bowl/etc.), send clarifying response without LLM
    if (portionUpdate?.ambiguous) {
      return streamEvents([
        { type: "text_delta", text: portionUpdate.clarification ?? "" },
        { type: "done" },
      ]);
    }

    // 3b. If it's a valid portion update, recalculate synchronously
    if (portionUpdate && portionUpdate.grams !== null) {
      const updatedFoodState = recalculateFoodState(foodState, portionUpdate);

      // Emit state_patch first, then stream LLM text
      return streamWithStatePatch(updatedFoodState, messages, portionUpdate);
    }

    // 4. Not a portion update — stream normal chat
    return streamChat(foodState, messages);
  } catch (err) {
    const message = sanitizeError(err);
    const status = err instanceof ValidationError ? 400 : 500;

    return new Response(
      JSON.stringify({ type: "error", message }) +
        "\n" +
        JSON.stringify({ type: "done" }) +
        "\n",
      {
        status,
        headers: { "Content-Type": "application/x-ndjson" },
      }
    );
  }
}

// ──────────────────────────────────────────────
// Response helpers
// ──────────────────────────────────────────────

/**
 * Stream a state_patch event followed by LLM chat text.
 */
async function streamWithStatePatch(
  foodState: FoodState,
  messages: Array<{ role: string; content: string }>,
  portionUpdate: PortionInfo
): Promise<Response> {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        // Emit state_patch first
        const patchEvent: StreamEvent = {
          type: "state_patch",
          patch: {
            currentPortion: foodState.currentPortion,
            nutritionLabel: foodState.nutritionLabel,
          },
        };
        controller.enqueue(
          encoder.encode(JSON.stringify(patchEvent) + "\n")
        );

        // Stream LLM text with updated state
        const llmMessages = prepareLlmMessages(messages, portionUpdate);

        let hasText = false;
        for await (const delta of streamChatResponse(
          foodState,
          llmMessages
        )) {
          hasText = true;
          const textEvent: StreamEvent = {
            type: "text_delta",
            text: delta,
          };
          controller.enqueue(
            encoder.encode(JSON.stringify(textEvent) + "\n")
          );
        }

        if (!hasText) {
          const defaultText = `I've updated the portion to ${portionUpdate.amount} ${portionUpdate.unit}${portionUpdate.grams ? ` (${portionUpdate.grams}g)` : ""}. The nutrition label has been recalculated. What else would you like to know?`;
          const textEvent: StreamEvent = {
            type: "text_delta",
            text: defaultText,
          };
          controller.enqueue(
            encoder.encode(JSON.stringify(textEvent) + "\n")
          );
        }

        controller.enqueue(
          encoder.encode(JSON.stringify({ type: "done" }) + "\n")
        );
      } catch (err) {
        const errorEvent: StreamEvent = {
          type: "error",
          message: sanitizeError(err),
        };
        controller.enqueue(
          encoder.encode(JSON.stringify(errorEvent) + "\n")
        );
        controller.enqueue(
          encoder.encode(JSON.stringify({ type: "done" }) + "\n")
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

/**
 * Stream a normal (non-portion-update) chat response.
 */
async function streamChat(
  foodState: FoodState,
  messages: Array<{ role: string; content: string }>
): Promise<Response> {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const llmMessages = prepareLlmMessages(messages, null);

        let hasText = false;
        for await (const delta of streamChatResponse(
          foodState,
          llmMessages
        )) {
          hasText = true;
          const textEvent: StreamEvent = {
            type: "text_delta",
            text: delta,
          };
          controller.enqueue(
            encoder.encode(JSON.stringify(textEvent) + "\n")
          );
        }

        if (!hasText) {
          const textEvent: StreamEvent = {
            type: "text_delta",
            text: "I'm not sure how to respond to that. Could you rephrase or ask me about the nutrition of your food?",
          };
          controller.enqueue(
            encoder.encode(JSON.stringify(textEvent) + "\n")
          );
        }

        controller.enqueue(
          encoder.encode(JSON.stringify({ type: "done" }) + "\n")
        );
      } catch (err) {
        const errorEvent: StreamEvent = {
          type: "error",
          message: sanitizeError(err),
        };
        controller.enqueue(
          encoder.encode(JSON.stringify(errorEvent) + "\n")
        );
        controller.enqueue(
          encoder.encode(JSON.stringify({ type: "done" }) + "\n")
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

/**
 * Quick non-streaming response for clarification-only flows.
 */
function streamEvents(events: StreamEvent[]): Response {
  const body = events.map((e) => JSON.stringify(e)).join("\n") + "\n";
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache",
    },
  });
}

// ──────────────────────────────────────────────
// Business logic helpers
// ──────────────────────────────────────────────

/**
 * Recalculate FoodState with a new portion.
 * Serving semantics:
 *   - Explicit grams/ounces → servings = 1
 *   - "N servings"          → servings = N  (from portionUpdate.servings)
 */
function recalculateFoodState(
  current: FoodState,
  newPortion: PortionInfo
): FoodState {
  const grams = newPortion.grams ?? current.currentPortion.grams ?? 100;
  const scaledNutrients = scaleNutrition(current.baseNutritionPer100g, grams);
  const dailyValuePercent = computeDailyValuePercent(scaledNutrients);

  const updatedPortion: PortionInfo = {
    ...newPortion,
    grams,
  };

  // servings = N when user said "N servings", otherwise 1
  const servings =
    newPortion.servings !== undefined
      ? newPortion.servings
      : newPortion.unit === "serving"
        ? newPortion.amount
        : 1;

  const updatedLabel = {
    foodName: current.analysis.foodName,
    servingSize: `${newPortion.amount} ${newPortion.unit}${grams ? ` (${grams}g)` : ""}`,
    servingGrams: grams,
    nutrients: scaledNutrients,
    dailyValuePercent,
    calories: scaledNutrients.calories,
    servings,
  };

  return {
    ...current,
    currentPortion: updatedPortion,
    nutritionLabel: updatedLabel,
  };
}

/**
 * Prepare messages for the LLM, stripping any client-supplied system messages
 * and optionally prepending a portion-update note.
 */
function prepareLlmMessages(
  messages: Array<{ role: string; content: string }>,
  portionUpdate: PortionInfo | null
): Array<{ role: string; content: string }> {
  // Strip any system messages the client may have sent (defence in depth)
  const clean = messages.filter((m) => m.role !== "system");
  const result = [...clean];

  if (portionUpdate) {
    const updateNote = `[System: The user updated their portion to ${portionUpdate.amount} ${portionUpdate.unit}${portionUpdate.grams ? ` (${portionUpdate.grams}g)` : ""}. The nutrition label has been recalculated based on this new portion. Acknowledge this update naturally in your response.]`;
    result.unshift({ role: "system", content: updateNote });
  }

  return result;
}
