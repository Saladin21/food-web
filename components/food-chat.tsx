"use client";

import * as React from "react";
import { Send, Loader2, Bot, User } from "lucide-react";

import type { ChatMessage, FoodState, StreamEvent } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

export type FoodChatProps = {
  foodState: FoodState | null;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
  onFoodStateChange: (foodState: FoodState) => void;
};

function isStreamEvent(data: unknown): data is StreamEvent {
  if (typeof data !== "object" || data === null) return false;
  const type = (data as Record<string, unknown>).type;
  return typeof type === "string";
}

async function parseChatError(response: Response): Promise<string> {
  const text = await response.text();
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      if (parsed?.type === "error" && typeof parsed.message === "string") {
        return parsed.message;
      }
    } catch {
      // Ignore malformed NDJSON lines.
    }
  }

  return text || "Chat request failed.";
}

export function FoodChat({
  foodState,
  messages,
  onMessagesChange,
  onFoodStateChange,
}: FoodChatProps) {
  const [input, setInput] = React.useState("");
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const disabled = !foodState;

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  async function handleSubmit() {
    if (!foodState || !input.trim() || isStreaming) return;

    const userMessage: ChatMessage = { role: "user", content: input.trim() };
    const nextMessages = [...messages, userMessage];
    onMessagesChange(nextMessages);
    setInput("");
    setError(null);
    setIsStreaming(true);

    let assistantContent = "";

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          foodState,
          messages: nextMessages,
        }),
      });

      if (!response.ok) {
        const message = await parseChatError(response);
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error("No response body from chat stream.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          let event: StreamEvent | null = null;
          try {
            const parsed = JSON.parse(trimmed);
            if (isStreamEvent(parsed)) {
              event = parsed;
            }
          } catch {
            // Ignore malformed lines; stream events are newline-delimited JSON.
            continue;
          }

          if (!event) continue;

          switch (event.type) {
            case "text_delta": {
              assistantContent += event.text;
              onMessagesChange([
                ...nextMessages,
                { role: "assistant", content: assistantContent },
              ]);
              break;
            }
            case "state_patch": {
              onFoodStateChange({
                ...foodState,
                ...event.patch,
                analysis: {
                  ...foodState.analysis,
                  ...event.patch.analysis,
                },
                fdcMatch: {
                  ...foodState.fdcMatch,
                  ...event.patch.fdcMatch,
                },
                baseNutritionPer100g: {
                  ...foodState.baseNutritionPer100g,
                  ...event.patch.baseNutritionPer100g,
                },
                currentPortion: {
                  ...foodState.currentPortion,
                  ...event.patch.currentPortion,
                },
                nutritionLabel: {
                  ...foodState.nutritionLabel,
                  ...event.patch.nutritionLabel,
                  nutrients: {
                    ...foodState.nutritionLabel.nutrients,
                    ...event.patch.nutritionLabel?.nutrients,
                  },
                  dailyValuePercent: {
                    ...foodState.nutritionLabel.dailyValuePercent,
                    ...event.patch.nutritionLabel?.dailyValuePercent,
                  },
                },
              });
              break;
            }
            case "error": {
              setError(event.message);
              break;
            }
            case "done": {
              setIsStreaming(false);
              return;
            }
          }
        }
      }

      // Finalize message if stream ended without a done event.
      if (assistantContent) {
        onMessagesChange([
          ...nextMessages,
          { role: "assistant", content: assistantContent },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsStreaming(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <Card className="flex h-[560px] flex-col overflow-hidden border-border bg-white shadow-sm">
      <CardHeader className="border-b border-border pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Bot className="h-5 w-5 text-primary" />
          Chat about this food
        </CardTitle>
      </CardHeader>

      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <Bot className="h-10 w-10 opacity-20" />
            {disabled ? (
              <p className="max-w-xs text-sm">
                Upload a food photo to start chatting about it.
              </p>
            ) : (
              <p className="max-w-xs text-sm">
                Ask about this food, or correct the portion like “Actually it
                was 200g.”
              </p>
            )}
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={cn(
              "flex gap-3",
              message.role === "user" ? "flex-row-reverse" : "flex-row"
            )}
          >
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground"
              )}
            >
              {message.role === "user" ? (
                <User className="h-4 w-4" />
              ) : (
                <Bot className="h-4 w-4" />
              )}
            </div>
            <div
              className={cn(
                "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                message.role === "user"
                  ? "rounded-br-md bg-primary text-primary-foreground"
                  : "rounded-bl-md bg-secondary text-secondary-foreground"
              )}
            >
              {message.content}
            </div>
          </div>
        ))}

        {isStreaming &&
          !messages.some((m) => m.role === "assistant") && (
            <div className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                <Bot className="h-4 w-4" />
              </div>
              <div className="space-y-2 rounded-2xl rounded-bl-md bg-secondary px-4 py-3">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
          )}
      </div>

      {error && (
        <div className="px-5 pb-3">
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}

      <CardContent className="border-t border-border bg-white pt-4">
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              disabled
                ? "Upload a photo first to chat"
                : "Ask about this food, or correct the portion like “Actually it was 200g.”"
            }
            disabled={disabled || isStreaming}
            rows={1}
            className="min-h-[48px] resize-none py-3"
          />
          <Button
            type="button"
            size="icon"
            className="h-10 w-10 shrink-0"
            disabled={disabled || isStreaming || !input.trim()}
            onClick={handleSubmit}
            aria-label="Send message"
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
