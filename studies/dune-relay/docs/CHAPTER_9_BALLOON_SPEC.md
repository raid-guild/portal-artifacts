# Chapter 9: Balloon Landing Zone

Status: ten authored levels; budgets remain open to human playtest tuning.

## Story

The Artificer helps the party stabilize conflicting docking signals between the twin towers. Queen Raida is heard through interrupted communications before the ascent. The player keeps their active raid member.

## Mechanic

Marked ordinary water/reed tiles count down 3 → 2 → 1 once per accepted move-consuming action, then toggle and reset. The marking follows tile identity through swaps and falls. Matching, blasting, or converting a marked tile into a power cleans it and credits the glitch goal once. Refills are ordinary. Reshuffles preserve surviving marks. Starting boosters prefer unmarked cells so they cannot orphan cleanup goals.

Invalid swaps and free tools do not advance the countdown. A valid paid action ticks once after ordinary resolution/current processing. Transformations and resulting matches resolve before companion grants and final win/loss evaluation. Their cascades do not tick recursively. A last-move transformation may win the level.

Use small countdown numbers and a restrained doubled-image flicker, with reduced-motion fading. Do not add explanatory board labels, phase names, arrows, or floating annotations. The introductory visual lesson retains reading time, Pause/Next, Skip, and replay controls.

## Authored sequence

| Level | Title | Goals | Moves |
| --- | --- | --- | ---: |
| 9.1 | SIGNAL DRIFT | 8 glitches | 26 |
| 9.2 | MOORING LINES | 28 water, 10 glitches | 26 |
| 9.3 | TOWER SIGNALS | 24 reeds, 20 water, 12 glitches | 25 |
| 9.4 | LANDING CHECKS | 30 reeds, 12 glitches | 26 |
| 9.5 | CROSSED ORDERS | 48 water, 14 glitches | 27 |
| 9.6 | SALTED RELAYS | 2 salt, 48 water, 14 glitches | 27 |
| 9.7 | PAIRED TOWERS | 34 reeds, 16 glitches | 27 |
| 9.8 | SIGNAL GARDEN | 38 water, 18 glitches | 26 |
| 9.9 | CLEAR THE AIR | 4 salt, 40 water, 18 glitches | 28 |
| 9.10 | CLOUD ROUTE | 34 water, 20 glitches | 28 |

Boards are distinct and connected. Layouts and one familiar supporting mechanic at a time develop the lesson. Each level has an individually spaced story stop, without groups requiring an extra picker.

## Access and ending

Requires the existing Dune Pass and an active playable raid member. The previous chapter opens the route through the story and kingdom flow. Legacy saves and explicit pending-arrival flags remain distinct. Replay grants no campaign rewards.

The supplied finale `/cinematics/balloon-cloud-ascent.mp4` plays after the win reveal, followed by closing dialogue and the kingdom map. Skip, natural completion, and reload preserve the same film → dialogue → map sequence. Film replay appears only on the chapter’s last-level replay choice. The next route leads to Raida’s cloud domain.

See [art and cutscene provenance](CHAPTER_9_10_ASSETS.md) and [campaign/lore direction](LORE_AND_CAMPAIGN_SPEC.md).

## Verification

The shared sky-chapter tests contain 120 deterministic wins: six existing companions across all twenty Chapter 9/10 levels, without purchased boosters. They verify the previous eighty level definitions remain unchanged, countdown/cleanup timing, tile identity, visible goal credit, special conversions, and phase-aware refill/rescue. Existing campaign/core and server progression tests also run. Bot routes establish mechanical feasibility, not a guaranteed human difficulty.
