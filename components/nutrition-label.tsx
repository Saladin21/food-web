"use client";

import type { NutritionLabel as NutritionLabelType } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function fmt(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return Number(value).toFixed(0);
}

function fmtOne(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return Number(value).toFixed(1).replace(/\.0$/, "");
}

function pct(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return `${Math.round(value)}%`;
}

type RowProps = {
  label: string;
  value: number | null | undefined;
  unit: string;
  dv?: number | null | undefined;
  indent?: boolean;
  bold?: boolean;
  thick?: boolean;
  medium?: boolean;
};

function amountWithUnit(
  value: number | null | undefined,
  unit: string
): string {
  if (value === null || value === undefined) return "—";
  return `${fmtOne(value)}${unit}`;
}

function LabelRow({
  label,
  value,
  unit,
  dv,
  indent = false,
  bold = false,
  thick = false,
  medium = false,
}: RowProps) {
  const valueText = amountWithUnit(value, unit);
  const dvText = pct(dv);

  return (
    <div
      className={[
        "flex items-baseline justify-between border-b border-black/10 py-1.5",
        thick ? "border-b-4 border-black" : "",
        medium ? "border-b-2 border-black/80" : "",
      ].join(" ")}
    >
      <span
        className={[
          "text-sm text-foreground",
          indent ? "pl-4" : "",
          bold ? "font-bold" : "",
        ].join(" ")}
      >
        {label}
      </span>
      <div className="flex items-baseline gap-3 text-sm">
        <span className={bold ? "font-bold" : ""}>{valueText}</span>
        {dvText && (
          <span className="w-10 text-right font-medium text-muted-foreground">
            {dvText}
          </span>
        )}
      </div>
    </div>
  );
}

export type NutritionLabelProps = {
  label: NutritionLabelType;
};

export function NutritionLabel({ label }: NutritionLabelProps) {
  const nutrients = label.nutrients;
  const dv = label.dailyValuePercent;
  const calories = label.calories;

  return (
    <Card className="overflow-hidden border-border bg-white shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Nutrition Facts</CardTitle>
        <p className="text-xs text-muted-foreground">{label.foodName}</p>
      </CardHeader>
      <CardContent className="nutrition-label">
        <div className="border-b-4 border-black pb-1">
          <p className="text-sm font-bold text-foreground">
            Serving Size {label.servingSize || "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            Serving weight {fmt(label.servingGrams)}g
          </p>
        </div>

        <div className="border-b border-black/10 py-1">
          <p className="text-xs font-bold text-foreground">
            Amount Per Serving
          </p>
        </div>

        <div className="flex items-baseline justify-between border-b-2 border-black/80 py-1">
          <span className="text-2xl font-black text-foreground">Calories</span>
          <span className="text-2xl font-black text-foreground">
            {fmt(calories)}
          </span>
        </div>

        <div className="flex justify-end border-b border-black/10 py-1">
          <span className="text-xs font-bold text-foreground">
            % Daily Value*
          </span>
        </div>

        <LabelRow
          label="Total Fat"
          value={nutrients.totalFat}
          unit="g"
          dv={dv.totalFat}
          bold
        />
        <LabelRow
          label="Saturated Fat"
          value={nutrients.saturatedFat}
          unit="g"
          dv={dv.saturatedFat}
          indent
        />
        <LabelRow label="Trans Fat" value={nutrients.transFat} unit="g" indent />
        <LabelRow
          label="Cholesterol"
          value={nutrients.cholesterol}
          unit="mg"
          dv={dv.cholesterol}
          bold
        />
        <LabelRow
          label="Sodium"
          value={nutrients.sodium}
          unit="mg"
          dv={dv.sodium}
          bold
        />
        <LabelRow
          label="Total Carbohydrate"
          value={nutrients.carbs}
          unit="g"
          dv={dv.carbs}
          bold
        />
        <LabelRow
          label="Dietary Fiber"
          value={nutrients.fiber}
          unit="g"
          dv={dv.fiber}
          indent
        />
        <LabelRow
          label="Total Sugars"
          value={nutrients.totalSugars}
          unit="g"
          indent
        />
        <LabelRow
          label="Includes Added Sugars"
          value={nutrients.addedSugars}
          unit="g"
          dv={dv.addedSugars}
          indent
        />
        <LabelRow
          label="Protein"
          value={nutrients.protein}
          unit="g"
          dv={dv.protein}
          bold
          medium
        />

        <div className="grid grid-cols-2 gap-x-4 border-b-4 border-black py-2">
          <div className="flex justify-between text-sm">
            <span className="text-foreground">Vitamin D</span>
            <span className="font-medium">
              {amountWithUnit(nutrients.vitaminD, "mcg")}
              {nutrients.vitaminD != null && pct(dv.vitaminD)
                ? ` ${pct(dv.vitaminD)}`
                : ""}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-foreground">Calcium</span>
            <span className="font-medium">
              {amountWithUnit(nutrients.calcium, "mg")}
              {nutrients.calcium != null && pct(dv.calcium)
                ? ` ${pct(dv.calcium)}`
                : ""}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-foreground">Iron</span>
            <span className="font-medium">
              {amountWithUnit(nutrients.iron, "mg")}
              {nutrients.iron != null && pct(dv.iron)
                ? ` ${pct(dv.iron)}`
                : ""}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-foreground">Potassium</span>
            <span className="font-medium">
              {amountWithUnit(nutrients.potassium, "mg")}
              {nutrients.potassium != null && pct(dv.potassium)
                ? ` ${pct(dv.potassium)}`
                : ""}
            </span>
          </div>
        </div>

        <p className="pt-2 text-[10px] leading-tight text-muted-foreground">
          * The % Daily Value (DV) tells you how much a nutrient in a serving of
          food contributes to a daily diet. 2,000 calories a day is used for
          general nutrition advice.
        </p>
      </CardContent>
    </Card>
  );
}
