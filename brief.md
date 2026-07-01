I am building a clean health webapp that chats with you about the food you're eating. The MVP should prioritize a working end-to-end flow over perfect nutrition accuracy.

After uploading a picture, the app will:

1. identify the single primary food in the image
2. estimate the portion size from the image
3. look up generic nutrition data using the FDA free API
4. present a complete FDA-style nutrition label for the food
5. let the user chat naturally about the food with streaming responses
6. allow portion corrections through chat, updating the nutrition label live

Reference for FDA-style label: https://www.fda.gov/food/nutrition-facts-label/how-understand-and-use-nutrition-facts-labell

## Tech stack

- Next.js + Vercel + shadcn/ui
- For LLM and vision: mimo-v2.5 through the official API. I will provide the API key in `.env`.
- For nutrition values: FDA free API.

## MVP workflow

1. User uploads a single image.
2. System identifies one primary food and estimates portion size.
3. System queries the FDA API for generic nutrition data and auto-picks the best match.
4. System presents a complete FDA-style nutrition label.
5. User can chat naturally about the food.
6. If the user corrects the portion in chat, for example “Actually it was about 200g,” the system recalculates and updates the nutrition label live.

## Chat behavior

- Chat should be streaming.
- Conversation should feel smooth, natural, and useful.
- The assistant can give practical food and nutrition advice.
- Avoid strong medical claims or certainty. For health conditions such as diabetes, allergies, pregnancy, or clinical diets, advise the user to check with a clinician.
- Include a clear disclaimer that nutrition values and portion estimates are approximate and not medical advice.

## Agent/tool behavior

- Use structured output where possible.
- Keep tools minimal.
- At minimum, the agent needs a tool for querying FDA nutrition data.
- The chat should be able to trigger structured state updates, especially:
  - portion updates
  - nutrition recalculation

## Out of scope for MVP

- No auth.
- No saved meal history.
- No multi-image upload.
- No multi-food plate analysis.
- No user confirmation step for FDA matches; auto-pick the best generic match.

*Prioritize a working end-to-end MVP.*
