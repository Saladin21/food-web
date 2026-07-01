/**
 * Low-level Mimo (OpenAI-compatible) API client.
 * Raw fetch to /chat/completions with api-key and Authorization headers.
 */
import { getMimoBaseUrl, getMimoApiKey } from "@/lib/env";

export interface MimoMessage {
  role: "system" | "user" | "assistant";
  content: string | MimoContentPart[];
}

export type MimoContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface MimoChatRequest {
  model: string;
  messages: MimoMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  max_completion_tokens?: number;
  response_format?: { type: "json_object" };
  thinking?: { type: "disabled" | "enabled" };
}

export interface MimoChatResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface MimoStreamChunk {
  id?: string;
  object?: string;
  created?: number;
  model?: string;
  choices?: Array<{
    index: number;
    delta: { role?: string; content?: string };
    finish_reason: string | null;
  }>;
}

/** Non-streaming completion. Used for vision analysis. */
export async function mimoCompletion(
  request: MimoChatRequest
): Promise<MimoChatResponse> {
  const baseUrl = getMimoBaseUrl();
  const apiKey = getMimoApiKey();

  const url = `${baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": apiKey,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ thinking: { type: "disabled" }, ...request }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Mimo API error (${res.status}): ${body || res.statusText}`
    );
  }

  return res.json();
}

/** Streaming completion. Used for chat. Returns the ReadableStream. */
export async function mimoStreamingCompletion(
  request: MimoChatRequest
): Promise<ReadableStream<Uint8Array>> {
  const baseUrl = getMimoBaseUrl();
  const apiKey = getMimoApiKey();

  const url = `${baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": apiKey,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ thinking: { type: "disabled" }, ...request, stream: true }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Mimo streaming API error (${res.status}): ${body || res.statusText}`
    );
  }

  if (!res.body) {
    throw new Error("Mimo streaming response has no body");
  }

  return res.body;
}
