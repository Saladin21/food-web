/**
 * Portion parser — interprets user text corrections for portion size.
 *
 * Supports natural language patterns like:
 *   - "Actually it was about 200g"          → explicit grams
 *   - "closer to 150 grams"                 → explicit grams
 *   - "actually 8 oz" / "it was around 4 ounces"  → ounces
 *   - "half" / "half as much"               → 0.5 × current portion
 *   - "double" / "twice" / "2x"            → 2 × current portion
 *   - "2 servings" / "3 servings"           → N × current portion
 *
 * Ambiguous units (cup, bowl, slice, etc.) → returns clarification request.
 */
import type { PortionInfo } from "@/lib/types";

const OZ_TO_G = 28.3495;

/**
 * Regex that matches a number optionally followed by a unit (g/grams/oz/etc).
 * Captures: full match, numeric amount, unit string (if present).
 */
const AMOUNT_UNIT_RE = /(\d+(?:\.\d+)?)\s*(g|gram|grams|oz|ounce|ounces|scoop|scoops|serving|servings|x|times)\b/gi;

/** Units that are inherently ambiguous without food-specific density data */
const AMBIGUOUS_UNITS = new Set([
  "cup", "cups",
  "bowl", "bowls",
  "plate", "plates",
  "slice", "slices",
  "piece", "pieces",
  "serving", "servings",
  "container", "containers",
  "pack", "packet", "packets",
  "bottle", "bottles",
  "can", "cans",
  "jar", "jars",
  "scoop", "scoops",
  "handful", "handfuls",
  "glass", "glasses",
]);

/** Words/phrases indicating multiplier semantics */
const HALF_RE = /\b(half|half as much)\b/i;
const DOUBLE_RE = /\b(double|twice|two times|two servings)\b/i;
const TRIPLE_RE = /\b(triple|three times|three servings)\b/i;

/**
 * Parse a user portion correction text.
 *
 * @param text     - Raw user message (e.g. "Actually it was 200g")
 * @param currentGrams - Current portion in grams (for relative calculations)
 * @returns Parsed PortionInfo or null if no portion expression found
 */
export function parsePortion(
  text: string,
  currentGrams: number | null
): PortionInfo | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // ── 1. Check for relative multipliers first (half/double/triple) ──
  // These take priority since they don't depend on finding a number+unit pair.

  const halfMatch = trimmed.match(HALF_RE);
  if (halfMatch && currentGrams !== null) {
    return {
      amount: 0.5,
      unit: "serving",
      grams: roundToOne(currentGrams * 0.5),
      ambiguous: false,
      raw: halfMatch[0],
      servings: 0.5,
    };
  }

  const doubleMatch = trimmed.match(DOUBLE_RE);
  if (doubleMatch && currentGrams !== null) {
    return {
      amount: 2,
      unit: "serving",
      grams: roundToOne(currentGrams * 2),
      ambiguous: false,
      raw: doubleMatch[0],
      servings: 2,
    };
  }

  const tripleMatch = trimmed.match(TRIPLE_RE);
  if (tripleMatch && currentGrams !== null) {
    return {
      amount: 3,
      unit: "serving",
      grams: roundToOne(currentGrams * 3),
      ambiguous: false,
      raw: tripleMatch[0],
      servings: 3,
    };
  }

  // ── 2. Find ALL amount+unit candidates in the text ──
  const candidates: Array<{
    amount: number;
    unit: string;
    index: number;
  }> = [];

  let m: RegExpExecArray | null;
  // Reset regex state
  AMOUNT_UNIT_RE.lastIndex = 0;

  while ((m = AMOUNT_UNIT_RE.exec(trimmed)) !== null) {
    candidates.push({
      amount: parseFloat(m[1]),
      unit: m[2].toLowerCase(),
      index: m.index,
    });
  }

  if (candidates.length === 0) {
    // ── 2b. Check for standalone "a cup", "a bowl" etc. ──
    const standaloneMatch = trimmed.match(
      /\b(?:a|an|one|1)\s+([a-zA-Z]+)\b/i
    );
    if (standaloneMatch) {
      const unit = standaloneMatch[1].toLowerCase();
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
    return null;
  }

  // ── 3. Classify candidates ──
  // Prefer grams over ounces over servings over ambiguous units
  const gramCandidate = candidates.find((c) =>
    ["g", "gram", "grams"].includes(c.unit)
  );
  const ozCandidate = candidates.find((c) =>
    ["oz", "ounce", "ounces"].includes(c.unit)
  );
  const servingCandidate = candidates.find((c) =>
    ["serving", "servings", "x", "times"].includes(c.unit)
  );
  const ambiguousCandidate = candidates.find((c) =>
    AMBIGUOUS_UNITS.has(c.unit)
  );
  const unknownCandidate = candidates.find((c) => !AMBIGUOUS_UNITS.has(c.unit) && !["g", "gram", "grams", "oz", "ounce", "ounces", "serving", "servings", "x", "times"].includes(c.unit));

  // ── 4. Process by priority ──

  // 4a. Grams
  if (gramCandidate) {
    return {
      amount: gramCandidate.amount,
      unit: "g",
      grams: gramCandidate.amount,
      ambiguous: false,
      raw: trimmed.substring(
        gramCandidate.index,
        gramCandidate.index + 20
      ).trim(),
    };
  }

  // 4b. Ounces
  if (ozCandidate) {
    const grams = roundToOne(ozCandidate.amount * OZ_TO_G);
    return {
      amount: ozCandidate.amount,
      unit: "oz",
      grams,
      ambiguous: false,
      raw: trimmed.substring(
        ozCandidate.index,
        ozCandidate.index + 20
      ).trim(),
    };
  }

  // 4c. N servings (relative to current)
  if (servingCandidate && currentGrams !== null) {
    const n = servingCandidate.amount;
    return {
      amount: n,
      unit: "serving",
      grams: roundToOne(currentGrams * n),
      ambiguous: false,
      raw: trimmed.substring(
        servingCandidate.index,
        servingCandidate.index + 20
      ).trim(),
      servings: n,
    };
  }

  // 4d. Ambiguous units (cup, bowl, slice etc.)
  if (ambiguousCandidate) {
    return {
      amount: ambiguousCandidate.amount,
      unit: ambiguousCandidate.unit,
      grams: null,
      ambiguous: true,
      clarification: `I need to know the specific weight for ${ambiguousCandidate.amount} "${ambiguousCandidate.unit}" of this food. Could you tell me the weight in grams or ounces?`,
      raw: trimmed.substring(
        ambiguousCandidate.index,
        ambiguousCandidate.index + 20
      ).trim(),
    };
  }

  // 4e. Unknown unit
  if (unknownCandidate) {
    return {
      amount: unknownCandidate.amount,
      unit: unknownCandidate.unit,
      grams: null,
      ambiguous: true,
      clarification: `I'm not sure how to convert "${unknownCandidate.unit}" to grams. Could you specify the weight in grams (e.g. "200g") or ounces?`,
      raw: trimmed.substring(
        unknownCandidate.index,
        unknownCandidate.index + 20
      ).trim(),
    };
  }

  return null;
}

function roundToOne(n: number): number {
  return Math.round(n * 10) / 10;
}
