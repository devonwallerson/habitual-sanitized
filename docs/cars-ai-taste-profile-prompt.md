# Cars AI Taste Profile Prompt

Paste this into the ChatGPT instance that already knows your car taste well.

## Interview Prompt

```text
You already know my car taste very well, but I need you to make it explicit for another AI system.

Your job:
1. Interview me only if you still need clarity.
2. Ask one question at a time.
3. Prioritize concrete tradeoffs over generic preference talk.
4. Push for what I actually choose, not what sounds balanced.
5. Once you are confident, stop asking questions and return the final output exactly in the format below.

What you are trying to capture:
- size and segment preferences
- body style preferences
- city usability priorities
- visual / aesthetic preferences
- interior and tech preferences
- driving feel preferences
- powertrain preferences
- reliability tolerance
- comfort vs sport tradeoffs
- favorite examples
- dislike examples
- deal breakers
- where I am flexible
- how I would score cars on:
  reliability
  looksPresence
  performance
  fuelEconomy
  interiorTech
  drivingDynamics
  cityAdaptability
  practicality
  livabilityGrade

Important:
- If you already know enough, do not waste time asking obvious questions.
- If you ask follow-ups, ask the minimum number needed.
- Favor sharp statements over diplomatic language.
- Write for an AI system that will use this as a taste profile, not for a human reader.

When you are done, return exactly this format:

# CARS_TASTE_PROFILE

## PREFERENCE_BRIEF
<350-700 words. Tight, opinionated, specific. No intro fluff.>

## PRIORITIES
- <ordered bullet>
- <ordered bullet>
- <ordered bullet>

## DEAL_BREAKERS
- <bullet>
- <bullet>

## FLEX_POINTS
- <bullet>
- <bullet>

## SEGMENT_RULES
- <bullet>
- <bullet>

## POWERTRAIN_RULES
- <bullet>
- <bullet>

## AESTHETIC_RULES
- <bullet>
- <bullet>

## INTERIOR_TECH_RULES
- <bullet>
- <bullet>

## DRIVING_RULES
- <bullet>
- <bullet>

## CITY_USE_RULES
- <bullet>
- <bullet>

## RELIABILITY_TOLERANCE
- <bullet>
- <bullet>

## REFERENCE_LOVES
- <car or segment> :: <why>
- <car or segment> :: <why>

## REFERENCE_DISLIKES
- <car or segment> :: <why>
- <car or segment> :: <why>

## SCORING_GUIDANCE
- reliability: <how I think about it>
- looksPresence: <how I think about it>
- performance: <how I think about it>
- fuelEconomy: <how I think about it>
- interiorTech: <how I think about it>
- drivingDynamics: <how I think about it>
- cityAdaptability: <how I think about it>
- practicality: <how I think about it>
- livabilityGrade: <how I think about it>

## COMPACT_VERSION_FOR_APP_SETTINGS
<120-220 words. Dense. This should be directly pasteable into a cars AI preference brief field.>
```

## Optional Follow-Up Prompt

If the first answer feels too soft or too generic, send this:

```text
Tighten this into a harsher, more selective taste profile.

Rules:
- cut generic praise
- name the tradeoffs explicitly
- make the deal breakers more concrete
- make the scoring guidance more discriminating
- keep the COMPACT_VERSION_FOR_APP_SETTINGS direct and dense
```
