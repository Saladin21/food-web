"use client";

import * as React from "react";
import { Leaf } from "lucide-react";

import type {
  AnalyzeFoodResponse,
  ChatMessage,
  FoodState,
} from "@/lib/types";
import { FoodImageUploader } from "@/components/food-image-uploader";
import { FoodSummaryCard } from "@/components/food-summary-card";
import { NutritionLabel } from "@/components/nutrition-label";
import { FoodChat } from "@/components/food-chat";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

async function parseAnalyzeError(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed.error === "string") {
      return parsed.error;
    }
  } catch {
    // Response body wasn't JSON — fall back to raw text.
  }
  return text || "Image analysis failed. Please try again.";
}

export default function Home() {
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const previewUrlRef = React.useRef<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [analysisError, setAnalysisError] = React.useState<string | null>(null);
  const [foodState, setFoodState] = React.useState<FoodState | null>(null);
  const [disclaimer, setDisclaimer] = React.useState<string>(
    "Nutrition values and portion estimates are approximate and not medical advice."
  );
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);

  React.useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  function setPreviewUrlWithCleanup(url: string | null) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url;
    setPreviewUrl(url);
  }

  async function handleImageSelected(file: File) {
    setAnalysisError(null);
    setFoodState(null);
    setMessages([]);

    const url = URL.createObjectURL(file);
    setPreviewUrlWithCleanup(url);

    setIsAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await fetch("/api/analyze-food", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const message = await parseAnalyzeError(response);
        throw new Error(message);
      }

      const data: AnalyzeFoodResponse = await response.json();

      if (!data.foodState) {
        throw new Error(
          "We couldn't identify the food in this image. Try a clearer photo or describe the food."
        );
      }

      setFoodState(data.foodState);
      if (data.disclaimer) setDisclaimer(data.disclaimer);
    } catch (err) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : "Something went wrong analyzing the image."
      );
      setPreviewUrlWithCleanup(null);
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleClear() {
    setPreviewUrlWithCleanup(null);
    setFoodState(null);
    setAnalysisError(null);
    setMessages([]);
  }

  function handleFoodStateChange(next: FoodState) {
    setFoodState(next);
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="mb-8 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Leaf className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Food Web
          </h1>
          <p className="text-sm text-muted-foreground">
            Snap a photo, see the nutrition facts, and chat about your meal.
          </p>
        </div>
      </header>

      <section className="mb-6">
        <FoodImageUploader
          onImageSelected={handleImageSelected}
          onClear={handleClear}
          isUploading={isAnalyzing}
          previewUrl={previewUrl}
          error={analysisError}
        />
      </section>

      {foodState && (
        <div className="space-y-6">
          <FoodSummaryCard foodState={foodState} />

          <div className="grid gap-6 lg:grid-cols-2">
            <NutritionLabel label={foodState.nutritionLabel} />
            <FoodChat
              foodState={foodState}
              messages={messages}
              onMessagesChange={setMessages}
              onFoodStateChange={handleFoodStateChange}
            />
          </div>

          <Alert variant="muted" className="bg-secondary/60">
            <AlertTitle className="text-sm font-medium">Disclaimer</AlertTitle>
            <AlertDescription className="text-xs leading-relaxed">
              {disclaimer}
            </AlertDescription>
          </Alert>
        </div>
      )}

      {!foodState && !isAnalyzing && (
        <div className="mt-8 rounded-xl border border-dashed border-border bg-white/50 p-6 text-center sm:p-10">
          <p className="text-sm font-medium text-foreground">
            Upload a food photo to get started
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            We&apos;ll identify the food, estimate the portion, and build a
            complete nutrition label.
          </p>
        </div>
      )}
    </main>
  );
}
