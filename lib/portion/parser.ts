/**
 * Portion parser — interprets user text corrections for portion size.
 *
 * Supported formats:
 *   - "200g", "200 grams"          → explicit grams
 *   - "4 oz", "4 ounces"           → convert to grams (1 oz ≈ 28.35 g)
 *   - "half", "half as much"       → 0.5 × current portion
 *   - "double", "twice", "2x"      → 2 × current portion
 *   - "2 servings", "3 servings"   → N × current portion
 *
 * Ambiguous units (cup, bowl, slice, etc.) → returns clarification request.
 */
import type { PortionInfo } from "@/lib/types";

const OZ_TO_G = 28.3495;

const GRAM_RE = /^(\d+(?:\.\d+)?)\s*(?:g|gram|grams)\s*$/i;
const OZ_RE = /^(\d+(?:\.\d+)?)\s*(?:oz|ounce|ounces)\s*$/i;
const SERVINGS_RE = /^(\d+(?:\.\d+)?)\s*(?:serving|servings|x|times)\s*$/i;
const HALF_RE = /^(half|half as much)\s*$/i;
const DOUBLE_RE = /^(double|twice|two times|2x|2×)\s*$/i;
const TRIPLE_RE = /^(triple|three times|3x|3×)\s*$/i;

/** Units that are inherently ambiguous without food-specific density data */
const AMBIGUOUS_UNITS = new Set([
  "cup",
  "cups",
  "bowl",
  "bowls",
  "plate",
  "plates",
  "slice",
  "slices",
  "piece",
  "pieces",
  "serving",
  "servings",
  "container",
  "containers",
  "pack",
  "packet",
  "packets",
  "bottle",
  "bottles",
  "can",
  "cans",
  "jar",
  "jars",
]);

/**
 * Parse a user portion correction text.
 * @param text - Raw user message
 * @param currentGrams - Current portion in grams (for relative calculations)
 * @returns Parsed PortionInfo or null if not a portion expression
 */
export function parsePortion(
  text: string,
  currentGrams: number | null
): PortionInfo | null {
  const trimmed = text.trim();

  // Try explicit grams
  let match = trimmed.match(GRAM_RE);
  if (match) {
    const grams = parseFloat(match[1]);
    return {
      amount: grams,
      unit: "g",
      grams,
      ambiguous: false,
      raw: trimmed,
    };
  }

  // Try ounces
  match = trimmed.match(OZ_RE);
  if (match) {
    const oz = parseFloat(match[1]);
    const grams = roundToOne(oz * OZ_TO_G);
    return {
      amount: oz,
      unit: "oz",
      grams,
      ambiguous: false,
      raw: trimmed,
    };
  }

  // Try portions relative to current
  match = trimmed.match(HALF_RE);
  if (match && currentGrams !== null) {
    return {
      amount: 0.5,
      unit: "serving",
      grams: roundToOne(currentGrams * 0.5),
      ambiguous: false,
      raw: trimmed,
    };
  }

  match = trimmed.match(DOUBLE_RE);
  if (match && currentGrams !== null) {
    return {
      amount: 2,
      unit: "serving",
      grams: roundToOne(currentGrams * 2),
      ambiguous: false,
      raw: trimmed,
    };
  }

  match = trimmed.match(TRIPLE_RE);
  if (match && currentGrams !== null) {
    return {
      amount: 3,
      unit: "serving",
      grams: roundToOne(currentGrams * 3),
      ambiguous: false,
      raw: trimmed,
    };
  }

  // Try "N servings" relative to current
  match = trimmed.match(SERVINGS_RE);
  if (match && currentGrams !== null) {
    const n = parseFloat(match[1]);
    return {
      amount: n,
      unit: "serving",
      grams: roundToOne(currentGrams * n),
      ambiguous: false,
      raw: trimmed,
    };
  }

  // Check for ambiguous descriptive units
  const wordMatch = trimmed.match(
    /^(\d+(?:\.\d+)?)\s+(.+)$/i
  );
  if (wordMatch) {
    const amount = parseFloat(wordMatch[1]);
    const unit = wordMatch[2].toLowerCase().trim();
    // Strip trailing punctuation
    const cleanUnit = unit.replace(/[.!?,]+$/, "");

    if (AMBIGUOUS_UNITS.has(cleanUnit)) {
      return {
        amount,
        unit: cleanUnit,
        grams: null,
        ambiguous: true,
        clarification: `I need to know the specific weight for "${cleanUnit}" of this food to calculate exact nutrition. Could you tell me the weight in grams or ounces?`,
        raw: trimmed,
      };
    }

    // Unknown unit — treat as ambiguous
    return {
      amount,
      unit: cleanUnit,
      grams: null,
      ambiguous: true,
      clarification: `I'm not sure how to convert "${cleanUnit}" to grams. Could you specify the weight in grams (e.g. "200g") or ounces?`,
      raw: trimmed,
    };
  }

  // Single words like "half" already matched above
  // Check for just unit words with implied 1
  const justWord = trimmed.match(/^(a\s+|an\s+)?(.+)$/i);
  if (justWord) {
    const unit = justWord[2].toLowerCase().trim().replace(/[.!?,]+$/, "");
    if (AMBIGUOUS_UNITS.has(unit)) {
      return {
        amount: 1,
        unit,
        grams: null,
        ambiguous: true,
        clarification: `I need to know the specific weight for 1 "${unit}" of this food. Could you tell me the weight in grams or ounces?`,
        raw: trimmed,
      };
    }
  }

  // Not a portion expression
  return null;
}

function roundToOne(n: number): number {
  return Math.round(n * 10) / 10;
}
