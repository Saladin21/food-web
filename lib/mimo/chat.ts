/**
 * Mimo chat — streaming conversation with food context.
 */
import { mimoStreamingCompletion, type MimoMessage } from "./client";
import { getMimoChatModel } from "@/lib/env";
import type { FoodState } from "@/lib/types";

export const SAFETY_SYSTEM_PROMPT = `You are a helpful food and nutrition assistant. You have access to the user's current food analysis and nutrition label.

IMPORTANT RULES:
- All nutrition values are approximate estimates, not laboratory analyses.
- Portion sizes are estimated from images or user description — they are not precise.
- Do NOT provide medical diagnoses, treatment recommendations, or therapeutic advice.
- For any questions about diabetes, allergies, pregnancy, eating disorders, kidney disease, or clinical diets, advise the user to consult a qualified healthcare professional.
- You CAN give practical, general food and nutrition information.
- You CAN suggest general healthy eating patterns.
- You CAN explain what nutrients are in their food and how they fit into a balanced diet.
- Keep responses concise and conversational.`;

/**
 * Build the context message with current food state for the LLM.
 */
export function buildFoodContextMessage(
  foodState: FoodState
): string {
  const label = foodState.nutritionLabel;
  const nutrients = label.nutrients;

  return [
    `## Current Food`,
    `**Food:** ${foodState.analysis.foodName}`,
    `**Matched:** ${foodState.fdcMatch.description} (FDC #${foodState.fdcMatch.fdcId})`,
    `**Portion:** ${foodState.currentPortion.amount} ${foodState.currentPortion.unit}` +
      (foodState.currentPortion.grams
        ? ` (${foodState.currentPortion.grams}g)`
        : ""),
    `**Serving size:** ${label.servingSize}`,
    ``,
    `### Nutrition (per current portion)`,
    `Calories: ${nutrients.calories ?? "unknown"} kcal`,
    `Protein: ${nutrients.protein ?? "unknown"} g`,
    `Total Fat: ${nutrients.totalFat ?? "unknown"} g`,
    `  Saturated Fat: ${nutrients.saturatedFat ?? "unknown"} g`,
    `  Trans Fat: ${nutrients.transFat ?? "unknown"} g`,
    `Cholesterol: ${nutrients.cholesterol ?? "unknown"} mg`,
    `Sodium: ${nutrients.sodium ?? "unknown"} mg`,
    `Total Carbohydrate: ${nutrients.carbs ?? "unknown"} g`,
    `  Dietary Fiber: ${nutrients.fiber ?? "unknown"} g`,
    `  Total Sugars: ${nutrients.totalSugars ?? "unknown"} g`,
    `  Added Sugars: ${nutrients.addedSugars ?? "unknown"} g`,
    `Vitamin D: ${nutrients.vitaminD ?? "unknown"} µg`,
    `Calcium: ${nutrients.calcium ?? "unknown"} mg`,
    `Iron: ${nutrients.iron ?? "unknown"} mg`,
    `Potassium: ${nutrients.potassium ?? "unknown"} mg`,
    ``,
    `**Important:** These values are approximate. Encourage the user to correct the portion if it seems off.`,
  ].join("\n");
}

/**
 * Stream chat response from Mimo. Yields text deltas.
 * @param foodState - The current food state for context
 * @param messages - Chat history (already includes the latest user message)
 */
export async function* streamChatResponse(
  foodState: FoodState,
  messages: Array<{ role: string; content: string }>
): AsyncGenerator<string> {
  const model = getMimoChatModel();

  const systemMsg: MimoMessage = {
    role: "system",
    content: [SAFETY_SYSTEM_PROMPT, buildFoodContextMessage(foodState)].join(
      "\n\n"
    ),
  };

  const mappedMessages: MimoMessage[] = messages.map((m) => ({
    role: m.role as "system" | "user" | "assistant",
    content: m.content,
  }));

  const stream = await mimoStreamingCompletion({
    model,
    messages: [systemMsg, ...mappedMessages],
    temperature: 0.7,
    max_completion_tokens: 700,
  });

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data: ")) continue;

        const data = trimmed.slice(6);

        // [DONE] signal from OpenAI-compatible APIs
        if (data === "[DONE]") continue;

        try {
          const chunk = JSON.parse(data);
          const delta = chunk?.choices?.[0]?.delta?.content;
          if (delta) {
            yield delta;
          }
        } catch {
          // Skip unparseable chunks
          continue;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
