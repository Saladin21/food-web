# Food Web MVP Implementation Plan

This plan is based on `brief.md`. The goal is a working end-to-end MVP: upload a food image, identify one primary food, estimate portion size, fetch FDA nutrition data, display a complete FDA-style label, and support natural streaming chat with live nutrition-label updates when the user corrects the portion.

Deployment to Vercel is intentionally out of scope for this plan.

## Phase 1 — Project scaffold

### 1. Initialize Next.js app

- Create a Next.js app in the current repo.
- Use TypeScript.
- Use App Router.
- Use Tailwind CSS.
- Add ESLint.
- Add base scripts:
  - `dev`
  - `build`
  - `start`
  - `lint`

### 2. Install and configure shadcn/ui

- Initialize shadcn/ui.
- Configure Tailwind and CSS variables.
- Configure component aliases.
- Add initial components:
  - `button`
  - `card`
  - `input`
  - `textarea`
  - `label`
  - `scroll-area`
  - `skeleton`
  - `separator`
  - `alert`
  - `badge`

### 3. Add environment config

- Create `.env.example`.
- Add required variables:
  - `MIMO_API_KEY=`
  - `MIMO_API_BASE_URL=`
  - `FDA_API_KEY=` if needed
  - `FDA_API_BASE_URL=https://api.nal.usda.gov/fdc/v1`
- Add a runtime environment validation helper.

## Phase 2 — Core data model

### 4. Define shared types

Create shared types for:

- uploaded image analysis
- detected food
- portion estimate
- FDA food search result
- nutrition facts
- chat message
- app state

Suggested files:

```txt
lib/types.ts
lib/nutrition/types.ts
lib/ai/types.ts
```

Core type examples:

```ts
type FoodAnalysis = {
  foodName: string;
  estimatedPortion: {
    amount: number;
    unit: string;
    grams?: number;
    confidence: "low" | "medium" | "high";
  };
  reasoning?: string;
};

type NutritionLabel = {
  foodName: string;
  servingSize: string;
  servingGrams: number;
  calories: number;
  totalFat: number;
  saturatedFat?: number;
  transFat?: number;
  cholesterol?: number;
  sodium?: number;
  totalCarbohydrate: number;
  dietaryFiber?: number;
  totalSugars?: number;
  addedSugars?: number;
  protein: number;
  vitaminD?: number;
  calcium?: number;
  iron?: number;
  potassium?: number;
};
```

## Phase 3 — FDA nutrition integration

### 5. Create FDA API client

Build a small FDA/FDC client.

Suggested files:

```txt
lib/fda/client.ts
lib/fda/normalize.ts
lib/fda/search.ts
```

Tasks:

- Add a search function for generic foods.
- Prioritize generic/Foundation/SR Legacy foods over branded results.
- Auto-pick the best match.
- Normalize FDA nutrients into the app's nutrition label format.

Suggested functions:

```ts
searchFdaFoods(query: string)
getBestFdaMatch(query: string)
getFoodDetails(fdcId: string)
normalizeFdaFoodToNutritionLabel(food, servingGrams)
```

### 6. Implement best-match logic

Small ranking rules:

- Prefer non-branded foods.
- Prefer exact or close name matches.
- Prefer common/generic food categories.
- Ignore irrelevant branded/package variants for MVP.

### 7. Implement portion scaling

Tasks:

- Store base nutrition per 100g where possible.
- Scale nutrition values to estimated or corrected portion grams.
- Add helper:

```ts
scaleNutrition(label, fromGrams, toGrams)
```

## Phase 4 — Mimo vision integration

### 8. Create Mimo API client

Suggested files:

```txt
lib/mimo/client.ts
lib/mimo/vision.ts
```

Tasks:

- Send uploaded image to the Mimo vision model.
- Request structured output.
- Extract:
  - primary food name
  - estimated portion
  - estimated grams if possible
  - confidence
  - short reasoning

### 9. Add vision prompt

Prompt should enforce:

- one primary food only
- generic food name
- portion estimate
- grams estimate
- no nutrition calculation from the vision model
- JSON output

Example output shape:

```json
{
  "foodName": "grilled chicken breast",
  "estimatedPortion": {
    "amount": 1,
    "unit": "piece",
    "grams": 150,
    "confidence": "medium"
  },
  "reasoning": "The image appears to show one medium chicken breast."
}
```

## Phase 5 — Backend API routes

### 10. Add image analysis route

Create:

```txt
app/api/analyze-food/route.ts
```

Responsibilities:

- Accept uploaded image.
- Call Mimo vision.
- Call FDA search using detected food name.
- Normalize nutrition label.
- Return full initial app state.

Response shape:

```ts
{
  analysis: FoodAnalysis;
  fdaMatch: {
    fdcId: string;
    description: string;
  };
  nutritionLabel: NutritionLabel;
  disclaimer: string;
}
```

### 11. Add nutrition recalculation route

Create:

```txt
app/api/recalculate-nutrition/route.ts
```

Responsibilities:

- Accept current food/FDA id and new portion.
- Convert user portion to grams if possible.
- Recalculate label.
- Return updated nutrition label.

### 12. Add streaming chat route

Create:

```txt
app/api/chat/route.ts
```

Responsibilities:

- Stream assistant responses.
- Include current food, portion, nutrition label, and disclaimer in context.
- Detect portion corrections.
- Return structured events when the nutrition label should update.

Possible stream events:

- `message_delta`
- `portion_update`
- `nutrition_label_update`
- `done`

## Phase 6 — Chat behavior and structured updates

### 13. Design chat state contract

The frontend needs to handle both text and state updates.

State shape:

```ts
{
  foodAnalysis: FoodAnalysis | null;
  nutritionLabel: NutritionLabel | null;
  messages: ChatMessage[];
  isAnalyzing: boolean;
  isChatStreaming: boolean;
}
```

### 14. Add portion correction handling

User may say:

- “Actually it was 200g”
- “It was half a bowl”
- “Make it 2 servings”
- “Closer to 1 cup”

Tasks:

- Chat route identifies correction.
- Convert correction to grams where possible.
- Recalculate nutrition.
- Stream natural response plus updated label event.

### 15. Add medical safety prompt

System prompt should include:

- Nutrition estimates are approximate.
- Avoid diagnosis or treatment claims.
- For diabetes, allergies, pregnancy, eating disorders, kidney disease, or clinical diets, advise clinician guidance.
- Still answer practical food questions naturally.

## Phase 7 — Frontend UI

### 16. Create main app layout

Files:

```txt
app/layout.tsx
app/page.tsx
app/globals.css
```

Design direction:

- clean health app
- calm colors
- simple card-based layout
- mobile-first
- image upload at top
- nutrition label and chat below

### 17. Build image uploader

Component:

```txt
components/food-image-uploader.tsx
```

Tasks:

- Accept image file.
- Show preview.
- Validate file type.
- Show loading state during analysis.
- Call `/api/analyze-food`.

### 18. Build nutrition label component

Component:

```txt
components/nutrition-label.tsx
```

Tasks:

- Use FDA-style visual hierarchy.
- Show:
  - serving size
  - calories
  - total fat
  - saturated fat
  - trans fat
  - cholesterol
  - sodium
  - total carbohydrates
  - fiber
  - sugars
  - added sugars if available
  - protein
  - vitamin D
  - calcium
  - iron
  - potassium
- Include approximation disclaimer.

### 19. Build chat component

Component:

```txt
components/food-chat.tsx
```

Tasks:

- Render message list.
- Add input box.
- Submit on Enter.
- Render streaming response text.
- Disable while no food has been analyzed.
- Handle structured stream events that update the label.

### 20. Build food summary card

Component:

```txt
components/food-summary-card.tsx
```

Shows:

- detected food
- estimated portion
- confidence
- FDA match used
- note: “You can correct the portion in chat.”

## Phase 8 — App integration

### 21. Wire upload → analysis → label

Tasks:

- User uploads image.
- Frontend sends image to `/api/analyze-food`.
- Store returned:
  - analysis
  - FDA match
  - nutrition label
- Render food summary and nutrition label.

### 22. Wire chat → streaming response

Tasks:

- Send messages and current food state to `/api/chat`.
- Render streaming assistant response.
- Preserve natural conversation.

### 23. Wire chat → live label updates

Tasks:

- Parse streamed structured events.
- If `nutrition_label_update` event appears:
  - update nutrition label immediately
  - update visible portion summary
- Assistant message should explain the update naturally.

## Phase 9 — Error and fallback behavior

### 24. Handle poor image recognition

If Mimo cannot identify food:

- Show a useful error.
- Ask user to upload a clearer image or describe the food manually.
- Do not crash.

### 25. Handle FDA no-match

If FDA lookup fails:

- Show fallback message.
- Let user chat, but explain nutrition label cannot be generated yet.
- Optional MVP fallback: ask user to describe the food more specifically.

### 26. Handle uncertain portion

If portion estimate lacks grams:

- Use a reasonable default if available.
- Tell user the estimate is rough.
- Encourage correction in chat.

### 27. Handle API failures

For each route:

- Return clean error messages.
- Avoid leaking API keys or raw provider errors.
- Add loading and retry states in the UI.

## Phase 10 — Quality checks

### 28. Add basic validation

Use `zod` for:

- env vars
- Mimo structured output
- FDA normalized data
- API request bodies

### 29. Add manual test scenarios

Test these flows:

1. Upload banana image.
2. Upload chicken breast image.
3. Upload pasta image.
4. Ask: “Is this good for weight loss?”
5. Ask: “Actually it was 200g.”
6. Ask a diabetes-related question.
7. FDA lookup failure.
8. Mimo vision failure.

### 30. Add lightweight automated tests

If time allows:

- Unit test nutrition scaling.
- Unit test FDA nutrient normalization.
- Unit test best-match ranking.
- Unit test portion update parsing if implemented separately.

## Suggested implementation order

1. Scaffold Next.js + shadcn.
2. Build static UI shell.
3. Build nutrition label component with mock data.
4. Build FDA client and normalization.
5. Build Mimo vision client.
6. Build `/api/analyze-food`.
7. Wire upload to real analysis.
8. Build streaming chat route.
9. Wire chat UI.
10. Add portion correction and live label update.
11. Add safety/disclaimer behavior.
12. Polish error states.
13. Run build, lint, and manual MVP tests.
