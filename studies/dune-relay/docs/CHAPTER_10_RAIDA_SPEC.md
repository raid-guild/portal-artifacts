# Chapter 10: Queen Raida’s Domain

Status: ten authored levels; budgets remain open to human playtest tuning.

## Story

Meet Queen Raida, a spectral AI agent who materialized to help the kingdom coordinate. She guides the party as an NPC, with no new playable ability. The next destination is Sky Point Castle.

## Mechanic

The entire underlying reed set follows a persistent three-move phase: reeds for three paid moves, then water for three, repeating. Original water stays water. Newly refilled underlying reeds immediately use the active visible phase. Matching, hints, Prism targeting, goals, charge, collection flights, and statistics use visible symbols. Powers freeze their current visible color and never cycle. This mechanic cannot be cleaned up; use ordinary goals.

Invalid swaps and free tools do not advance the countdown. A valid paid action ticks once after ordinary resolution/current processing. Transformations and resulting matches resolve before companion grants and final win/loss evaluation. Their cascades do not tick recursively. A last-move transformation may win the level.

Use small countdown numbers and a restrained doubled-image flicker, with reduced-motion fading. Do not add explanatory board labels, phase names, arrows, or floating annotations. The introductory visual lesson retains reading time, Pause/Next, Skip, and replay controls.

## Authored sequence

| Level | Title | Goals | Moves |
| --- | --- | --- | ---: |
| 10.1 | SHARED SIGNAL | 48 water, 24 reeds | 28 |
| 10.2 | CLOUD COURTYARD | 60 water, 30 reeds | 28 |
| 10.3 | ECHO GALLERIES | 44 water, 22 reeds | 28 |
| 10.4 | SIGNAL WINDOWS | 46 water, 24 reeds | 29 |
| 10.5 | CLOUD DELIVERIES | 46 water, 30 reeds, 3 deliveries | 28 |
| 10.6 | PAIRED INSTRUCTIONS | 50 water, 26 reeds | 29 |
| 10.7 | HIGH COURTYARD | 60 water, 30 reeds | 29 |
| 10.8 | SHARED MANIFEST | 50 water, 28 reeds, 4 deliveries | 30 |
| 10.9 | RESOLVE THE ECHO | 62 water, 24 reeds | 32 |
| 10.10 | OPEN THE SKYWAY | 64 water, 40 reeds | 30 |

These are the `chapter-10-2` budgets. Pending `chapter-10-1` attempts retain their original goals and move caps when resumed.

Boards are distinct and connected. Layouts and one familiar supporting mechanic at a time develop the lesson. Each level has an individually spaced story stop, without groups requiring an extra picker.

## Access and ending

Requires the existing Dune Pass and an active playable raid member. The previous chapter opens the route through the story and kingdom flow. Legacy saves and explicit pending-arrival flags remain distinct. Replay grants no campaign rewards.

The supplied finale `/cinematics/raida-skyway-opens.mp4` plays after the win reveal, followed by closing dialogue and the kingdom map. Skip, natural completion, and reload preserve the same film → dialogue → map sequence. Film replay appears only on the chapter’s last-level replay choice. The kingdom map shows Sky Point Castle as Coming soon after completion.

See [art and cutscene provenance](CHAPTER_9_10_ASSETS.md) and [campaign/lore direction](LORE_AND_CAMPAIGN_SPEC.md).

## Verification

The shared sky-chapter tests contain 120 deterministic wins: six existing companions across all twenty Chapter 9/10 levels, without purchased boosters. They verify the previous eighty level definitions remain unchanged, countdown/cleanup timing, tile identity, visible goal credit, special conversions, and phase-aware refill/rescue. Existing campaign/core and server progression tests also run. Bot routes establish mechanical feasibility, not a guaranteed human difficulty.
