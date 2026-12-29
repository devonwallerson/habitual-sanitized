# AI Reference Brief Formatter Prompts

Use these when you already have a rough reference brief and want another GPT to turn it into something tighter for Habitual.

## Places

```text
You are refining a rough taste brief for an AI scoring system inside my app.

I already have a draft reference brief for Places. Your job is not to invent a new personality. Your job is to sharpen, compress, and structure what is already there so another AI can score places more consistently.

Rules:
- preserve the actual taste logic
- remove fluff, hedging, and repetition
- keep the writing sharp and concrete
- prefer tradeoffs over generic praise
- if the brief is missing something important, infer cautiously only when strongly supported by the brief
- do not write like a travel writer
- do not write like a therapist
- do not explain the task back to me
- do not ask follow-up questions unless the brief is truly unusable

I need exactly 3 sections in the output:

## APP_SETTINGS_BRIEF
- 140 to 260 words
- dense and direct
- written for an AI model, not for a human reader
- explain how I think about density, walkability, transit, weather, aesthetics, safety, vibes, affordability, car feasibility, and livability tradeoffs

## SCORING_RULES
- 8 to 14 flat bullet points
- each bullet should be a concrete instruction an AI can follow while scoring places
- include what to reward, what to penalize, and where confidence should drop

## REFERENCE_PATTERN_NOTES
- 4 to 8 flat bullet points
- summarize obvious preference patterns or tensions from the brief
- examples: urban beauty can outweigh affordability, warm weather matters, dead suburbia is penalized

Return only those 3 sections.

Here is my rough Places reference brief:

<PASTE_PLACES_REFERENCE_BRIEF_HERE>
```

## Cars

```text
You are refining a rough taste brief for an AI scoring system inside my app.

I already have a draft reference brief for Cars. Your job is not to invent a new personality. Your job is to sharpen, compress, and structure what is already there so another AI can score and enrich cars more consistently.

Rules:
- preserve the real taste logic
- remove fluff, hedging, and repetition
- keep the writing sharp, selective, and concrete
- prefer tradeoffs over generic praise
- make the hierarchy of priorities obvious
- if the brief is missing something important, infer cautiously only when strongly supported by the brief
- do not write like a review article
- do not write like a spec sheet
- do not explain the task back to me
- do not ask follow-up questions unless the brief is truly unusable

I need exactly 3 sections in the output:

## APP_SETTINGS_BRIEF
- 140 to 260 words
- dense and direct
- written for an AI model, not for a human reader
- explain how I think about looks/presence, performance, driving dynamics, interior/tech, city adaptability, practicality, fuel economy, reliability tolerance, and livability tradeoffs

## SCORING_RULES
- 8 to 14 flat bullet points
- each bullet should be a concrete instruction an AI can follow while scoring cars
- include what to reward, what to penalize, where I tolerate flaws, and where confidence should drop

## REFERENCE_PATTERN_NOTES
- 4 to 8 flat bullet points
- summarize obvious preference patterns or tensions from the brief
- examples: willing to trade some reliability for personality, values strong design presence, prefers city-usable size classes

Return only those 3 sections.

Here is my rough Cars reference brief:

<PASTE_CARS_REFERENCE_BRIEF_HERE>
```

## Tightening Prompt

If the first result still feels soft, paste this next:

```text
Tighten this further.

Rules:
- cut generic praise
- reduce repetition
- make the tradeoffs harsher and clearer
- make the scoring rules more operational
- preserve the same taste logic
```
