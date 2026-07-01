import { z } from "zod";

/**
 * Environment variable schema.
 * API keys are optional at schema level so the app builds without .env,
 * but getFdaApiKey() / getMimoApiKey() throw at runtime if missing.
 */
const envSchema = z.object({
  // ─── Mimo (OpenAI-compatible) ───
  MIMO_API_KEY: z.string().optional(),
  MIMO_API_BASE_URL: z
    .string()
    .url()
    .default("https://api.xiaomimimo.com/v1"),
  MIMO_VISION_MODEL: z.string().default("mimo-v2.5"),
  MIMO_CHAT_MODEL: z.string().default("mimo-v2.5-pro"),

  // ─── USDA FDC ───
  FDA_API_KEY: z.string().optional(),
  FDA_API_BASE_URL: z
    .string()
    .url()
    .default("https://api.nal.usda.gov/fdc/v1"),
});

export type Env = z.infer<typeof envSchema>;

let _parsed: Env | null = null;

function getEnv(): Env {
  if (!_parsed) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      console.warn(
        "[env] Invalid environment variables:",
        result.error.flatten().fieldErrors
      );
      // Return defaults for missing optional fields
      _parsed = envSchema.parse({});
    } else {
      _parsed = result.data;
    }
  }
  return _parsed;
}

/** Get USDA FDC API key or throw. Call only when actually making an FDC request. */
export function getFdaApiKey(): string {
  const key = process.env.FDA_API_KEY || getEnv().FDA_API_KEY;
  if (!key) {
    throw new Error(
      "FDA_API_KEY is not set. Add it to your .env file to use USDA FDC nutrition lookups."
    );
  }
  return key;
}

/** Get Mimo API key or throw. Call only when actually making a Mimo request. */
export function getMimoApiKey(): string {
  const key = process.env.MIMO_API_KEY || getEnv().MIMO_API_KEY;
  if (!key) {
    throw new Error(
      "MIMO_API_KEY is not set. Add it to your .env file to use Mimo AI."
    );
  }
  return key;
}

/** Accessor functions that return defaults when the env var is unset */
export function getFdaBaseUrl(): string {
  return getEnv().FDA_API_BASE_URL;
}

export function getMimoBaseUrl(): string {
  return getEnv().MIMO_API_BASE_URL;
}

export function getMimoVisionModel(): string {
  return getEnv().MIMO_VISION_MODEL;
}

export function getMimoChatModel(): string {
  return getEnv().MIMO_CHAT_MODEL;
}
