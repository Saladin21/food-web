import { NextRequest } from "next/server";
import { streamChatResponse } from "@/lib/mimo/chat";
import { parsePortion } from "@/lib/portion/parser";
import { scaleNutrition } from "@/lib/nutrition/scale";
import { computeDailyValuePercent } from "@/lib/nutrition/constants";
import { sanitizeError, ValidationError } from "@/lib/errors";
import type {
  FoodState,
  PortionInfo,
  NutritionLabel,
  StreamEvent,
} from "@/lib/types";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const chatRequestSchema = z.object({
  foodState: z.any(), // Runtime validated by shape
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant", "system"]),
      content: z.string().min(1),
    })
  ).min(1),
});

export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate request
    const body = await request.json().catch(() => {
      throw new ValidationError("Invalid JSON body.");
    });

    const parsed = chatRequestSchema.parse(body);
    const { foodState, messages } = parsed;

    // 2. Validate foodState has required fields
    if (
      !foodState.analysis ||
      !foodState.fdcMatch ||
      !foodState.baseNutritionPer100g ||
      !foodState.currentPortion ||
      !foodState.nutritionLabel
    ) {
      throw new ValidationError("Invalid foodState: missing required fields.");
    }

    const typedFoodState = foodState as FoodState;

    // 3. Get latest user message
    const latestUserMsg = [...messages]
      .reverse()
      .find((m) => m.role === "user");
    if (!latestUserMsg) {
      throw new ValidationError("No user message found.");
    }

    const userText = latestUserMsg.content.trim();

    // 4. Try to parse as a portion correction
    const portionUpdate = parsePortion(
      userText,
      typedFoodState.currentPortion.grams
    );

    // 4a. If ambiguous (cup/bowl/etc.), send clarifying response without LLM
    if (portionUpdate?.ambiguous) {
      return streamEvents([
        { type: "text_delta", text: portionUpdate.clarification ?? "" },
        { type: "done" },
      ]);
    }

    // 4b. If it's a valid portion update, recalculate synchronously
    let updatedFoodState = typedFoodState;
    if (portionUpdate && portionUpdate.grams !== null) {
      updatedFoodState = recalculateFoodState(
        typedFoodState,
        portionUpdate
      );

      // Emit state_patch first
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          try {
            // Emit state_patch
            const patchEvent: StreamEvent = {
              type: "state_patch",
              patch: {
                currentPortion: updatedFoodState.currentPortion,
                nutritionLabel: updatedFoodState.nutritionLabel,
              },
            };
            controller.enqueue(
              encoder.encode(JSON.stringify(patchEvent) + "\n")
            );

            // Stream LLM text with updated state
            const llmMessages = prepareLlmMessages(
              messages,
              portionUpdate
            );

            let hasText = false;
            for await (const delta of streamChatResponse(
              updatedFoodState,
              llmMessages
            )) {
              hasText = true;
              const textEvent: StreamEvent = { type: "text_delta", text: delta };
              controller.enqueue(
                encoder.encode(JSON.stringify(textEvent) + "\n")
              );
            }

            if (!hasText) {
              // LLM returned nothing — provide a default response
              const defaultText = `I've updated the portion to ${portionUpdate.amount} ${portionUpdate.unit}${portionUpdate.grams ? ` (${portionUpdate.grams}g)` : ""}. The nutrition label has been recalculated. What else would you like to know?`;
              const textEvent: StreamEvent = { type: "text_delta", text: defaultText };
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

    // 5. Not a portion update — stream normal chat
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const llmMessages = prepareLlmMessages(messages, null);

          let hasText = false;
          for await (const delta of streamChatResponse(
            updatedFoodState,
            llmMessages
          )) {
            hasText = true;
            const textEvent: StreamEvent = { type: "text_delta", text: delta };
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
  } catch (err) {
    const message = sanitizeError(err);
    const status = err instanceof ValidationError ? 400 : 500;

    return new Response(
      JSON.stringify({ type: "error", message }) + "\n" + JSON.stringify({ type: "done" }) + "\n",
      {
        status,
        headers: { "Content-Type": "application/x-ndjson" },
      }
    );
  }
}

// ─── Helper functions ───

/**
 * Recalculate FoodState with a new portion.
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

  const updatedLabel: NutritionLabel = {
    foodName: current.analysis.foodName,
    servingSize: `${newPortion.amount} ${newPortion.unit}${grams ? ` (${grams}g)` : ""}`,
    servingGrams: grams,
    nutrients: scaledNutrients,
    dailyValuePercent,
    calories: scaledNutrients.calories,
    servings: newPortion.amount,
  };

  return {
    ...current,
    currentPortion: updatedPortion,
    nutritionLabel: updatedLabel,
  };
}

/**
 * Prepare messages for the LLM, including the portion update context.
 */
function prepareLlmMessages(
  messages: Array<{ role: string; content: string }>,
  portionUpdate: PortionInfo | null
): Array<{ role: string; content: string }> {
  // If there was a portion update, prepend a system-style context message
  // to explain the update to the LLM
  const result = [...messages];

  if (portionUpdate) {
    const updateNote = `[System: The user updated their portion to ${portionUpdate.amount} ${portionUpdate.unit}${portionUpdate.grams ? ` (${portionUpdate.grams}g)` : ""}. The nutrition label has been recalculated based on this new portion. Acknowledge this update naturally in your response.]`;
    result.unshift({ role: "system", content: updateNote });
  }

  return result;
}

/**
 * Helper to create a simple streaming response for clarification-only cases.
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
