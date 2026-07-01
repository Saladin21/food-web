"use client";

import type { FoodState, PortionConfidence } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Apple, Scale, Info } from "lucide-react";

export type FoodSummaryCardProps = {
  foodState: FoodState;
};

function confidenceVariant(
  confidence?: PortionConfidence
): "low" | "medium" | "high" {
  return confidence ?? "medium";
}

function isNoNutritionMatch(fdcMatch: FoodState["fdcMatch"]): boolean {
  return (
    fdcMatch.fdcId === 0 ||
    fdcMatch.dataType === "Unknown" ||
    !fdcMatch.nutrientsPer100g
  );
}

export function FoodSummaryCard({ foodState }: FoodSummaryCardProps) {
  const { analysis, fdcMatch, currentPortion } = foodState;
  const noMatch = isNoNutritionMatch(fdcMatch);

  return (
    <Card className="overflow-hidden border-border bg-white shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Apple className="h-5 w-5 text-primary" />
          Detected food
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold capitalize leading-tight text-foreground">
            {analysis.foodName}
          </h2>
          {analysis.reasoning && (
            <p className="mt-1 text-sm text-muted-foreground">
              {analysis.reasoning}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-secondary/60 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Scale className="h-3.5 w-3.5" />
              Estimated portion
            </div>
            <p className="mt-1 text-base font-semibold text-foreground">
              {currentPortion.amount} {currentPortion.unit}
              {currentPortion.grams ? ` (${currentPortion.grams}g)` : ""}
            </p>
            <Badge
              variant={confidenceVariant(analysis.estimatedPortion.confidence)}
              className="mt-2 capitalize"
            >
              {analysis.estimatedPortion.confidence} confidence
            </Badge>
          </div>

          <div className="rounded-lg bg-secondary/60 p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Info className="h-3.5 w-3.5" />
              Nutrition source
            </div>
            {noMatch ? (
              <>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  No nutrition match found
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Estimated only — portions and values are rough approximations.
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm font-semibold text-foreground line-clamp-2">
                  {fdcMatch.description}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  FDC ID {fdcMatch.fdcId}
                </p>
              </>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          You can correct the portion any time in chat, for example “Actually it
          was about 200g.”
        </p>
      </CardContent>
    </Card>
  );
}
