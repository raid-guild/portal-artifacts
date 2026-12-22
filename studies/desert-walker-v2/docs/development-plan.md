# The Long Crossing · Chapter one development plan

[Phase 8 roadmap and playtest gates](immersion-plan.md#84--the-missing-perimeter) · The missing perimeter, Lab 7, Project Graft and the Sirocco report.

**9.3.6 · [Beyond radio range](chapter-playtest.md#936--beyond-radio-range).** Install the hosted crossing as a standalone app. Cache the game and local soundtrack together. Keep live audio on the network and let static carry the player to a local station when the signal drops. Apply updates from the title without interrupting a crossing. Keep the downloaded HTML independent.

**9.3.7 · [An afternoon at Sirocco](chapter-playtest.md#937--an-afternoon-at-sirocco).** Add the fishing rod at the shore and a companion link in the credits. Observe a first crossing without the guide. Test physical phones, small screens, suspend and resume, long-haul performance, old saves, photo recovery and continued play through all three milestones. Check an offline cold launch after an update. Record actual device and browser versions alongside observations.

**9.3.8 · Launch preparation.** Freeze features, verify the public game and archive, curate spoiler-free stills and the captioned trailer, check credits, support links and social cards. Prepare launch copy and release notes for 1.0.

**9.3.5 · [Resonance](chapter-playtest.md#935--resonance).** Seven rhythms share a 12-charge loop, with the same timing rules in Graft’s Heart view.

**9.3.4 · Before the silence.** Carry the colony’s sunrise emblem from the pilot’s sleeve to the orchard billboard and harvest poster. Keep the discoveries optional and the original fieldwork intact.

- **A · Walker 17.** Frame the pilot, goggles and crew snapshot through the broken canopy. Check the log and goggles independently.
- **B · Pump House Six.** Leave the machinery bay open. Check the disconnected belt and watch the pressure gauge when the pipe knocks.
- **C · Survey Archive.** Enter the map room on foot. Compare the two editions of the survey under the slatted window light. Return to the yard for the field paper and foil.

**9.3.2 and 9.3.3 · First crossing.** Fit the controls to the pilot and make the first trip possible without a guide. Keep the controls local to the device. Keep the journey portable. Use the existing Orders screen and survey papers for directions, with no required detour or extra tutorial window.

- **Controls.** Check drag and click-to-look, sensitivity and vertical inversion, keyboard rebinding and reset. Right-click, Shift+F10 and a hold on Inspect should open the same nearby actions. A tap should still open the list. Verify a short landscape screen as well as portrait.
- **First journey.** Start without a save. Reach the pilot seat, get under way and follow the gyro. Try both the direct route and the smoke sighting. Check the instructions again after the flyby, after a pickup, on reload and after filing the report. Do not reveal the alternate outcomes in advance.
- **Next playtest.** Observe where a new pilot hesitates before offering help. Record the camera, device, action attempted and what the pilot expected to happen.

**9.3.1 · [Across the dunes](chapter-playtest.md#931--across-the-dunes)** folds the Passing Signal into the crossing, adds one unmarked fossil site and reduces rendering work during Graft and Gardener play. Keep the survey route, save format and all three outcomes unchanged.

**9.2.5 · [The Quiet Between](chapter-playtest.md#925--the-quiet-between)** adds ambient details to the crossing, the cabin and the two transformed Walkers. The shared gust and growth signals follow the current scene without adding an objective.

**9.2.3 and 9.2.4 · [Who owns the crossing?](chapter-playtest.md#923-and-924--who-owns-the-crossing)** connects the pilot’s page, pump readings and Lab 7 records. The cultivation bench asks before publication. Orders and the contract reflect the consequences across saves.

**9.2 · [The Crossing Remembered](chapter-playtest.md#92--the-crossing-remembered)** brings the player’s route, album and recovered records together. Reopen a journey from the archive, revisit an earned film, download an illustrated report or take the save and photographs to another browser.

**9.1 · [Project Graft](chapter-playtest.md#91--project-graft)** adds the Lab 7 choice, a separate Before Graft save, the quarantine transmission, the third stamp and continued play in the fused X19.

**9.0 · [The Gardener](chapter-playtest.md#90--the-gardener)** connects the Resonance retrofit to the exterior rig, a forest film and a second independent stamp. File the Sirocco report before fitting the rig to keep both milestones on one crossing.

For film checks, sample the tank close-up, seed spray, landing, ridge crossing and forest hold. Keep the high preset below 900,000 triangles and 320 draw calls per sampled frame, and Low below 320,000 triangles. The wide shots include both the full Walker and the canopy. The measured high peak of 859,492 triangles is comparable to the playable Bow view at 866,693. Keep the separate Trail limits of 795,000 on High and 575,000 on Low. Verify that finishing and skipping during load both release the film geometry and textures.

**8.9 · [Contract fulfilled](immersion-plan.md#89--contract-fulfilled)** brings the first retrieval, photo credits and return to exploration into the Sirocco playtest.

**Current plan · [8.7 through 9.2](immersion-plan.md#87--sirocco-and-the-return-journey).** Reopen exploration after landfall and connect the intake to the research bench. Contract Fulfilled, The Gardener and Project Graft are successive milestones. Each ends with credits drawn from the player’s photographs and a choice to continue or return to the title.

**Chapter review · 7.6–7.10.** See the [playtest guide](chapter-playtest.md) for the direct crossing and seven optional saves. This earlier build stopped at intake verification.

**7.5 · The surveyor’s routine.** Make a short trip feel worth remembering before stretching the map. Use the existing wreck and flower beds to test what a player can see, take home and do between stops. Every phase ends with a playable crossing. Sirocco ends this chapter. Keep its consequences open.

## 7.5 · One complete trip

| Work | Player experience | Acceptance |
| --- | --- | --- |
| Journey records | Notes, leads, photos and samples can be discovered in different orders. | Old journeys load. No duplicate jars. A lead does not consume a personal pin. A second journey has its own album. |
| Photography | Frame the Walker from the drone, or a distant ridge from the scope. Save an image without controls. Open Photos on the clipboard, caption it, download it or mark the location. | Shooting stays in the view. Photos work between sites, with no mission prerequisite. Reload restores them on the same browser and origin. A full or blocked image store cannot break a journey save. |
| Fieldwork | Read Walker 17’s physical page, track the white ridge on the gyro, and collect blue glass and a blossom. Inspect the jars in the cabin. | Both sites share a collection action. The flower stains the fluid. The glass catches the light. Either order works, with no forced pickups. |
| Resonance | Use the cockpit drive unit, time the pulses and earn a minute of 4× cruise. Choose a view over the world or a black background. | Parking and nearby hazards return travel to normal. Steering keeps cruise active. A discovery still stops the Walker. Pause and visibility changes never spend charge in the background. Controls, audio and flight timing stay responsive. |
| Review | Test the whole trip and supply short approaches for a second pass. | Play from a fresh journey and from imported checkpoints. Compare desktop and narrow touch layouts, reduced motion, muted sound, old saves, duplicate collection and reload. |

**Why the ridge comes first.** The pilot’s drawing gives a real destination in the current build. The reverse of the recovered sheet gives the Pump House Six grid reference. The gyro, paper map and field log must always agree on a reachable point.

**Storage boundary.** Keep image blobs and captions in a browser album keyed to the journey. Keep pins, collected objects, charge and elapsed journey time in the small portable JSON save. Label the local album clearly and allow individual downloads. Test restricted storage and the standalone HTML file. Before broader distribution, consider a separate portable album archive.

## Chapter review scope

### 7.6 · The long leg

Build a larger basin and Pump House Six off the direct bearing. Move the nearby flower and worm beds farther from Walker 17 and from one another. Give each a separate leg of the journey and check the view through the periscope before choosing the final distances. Migrate existing saves, map pins and test routes together. The reverse of Walker 17’s page unlocks its chart lead. Survey from afar, line up the stacks through the scope, engage course hold and charge the drive. Explore a walkable pump yard, file its pressure strip, collect a mineral rosette and recover a harvester and two vats. The strip reveals the Black Hollow. Make the drive tool a reusable unit with a home in the cabin and sockets for future tasks.

Test both routes. Target 40–50 minutes at regular throttle to Sirocco and 25–35 minutes for the detour to Six. Tune against actual drives. Extend the terrain, map bounds, sky visibility and balloon together. Check old arrival saves and preserve their safe landing. No line of flags leading from one landmark to the next.

### 7.7 · Black Hollow and exposure

Place the hollow another 12–18 ordinary minutes beyond Six. The first close approach offers a skippable flight over black-stained sand. Use the shared collection action for a live worm that wriggles and taps the jar. Repeat colonies remain quiet. Add reversible exposure, a readable return route, shelter and bunk recovery with Resonance or assisted rest.

Test early discovery, a safe drone survey, a live specimen collected on foot, a return under impaired visibility and a save with the worm aboard. Keep the center of the player’s view readable.

### 7.8 · Return to the wells

Connect the harvester to recurring flower and worm colonies. Preserve the red and black stains, independent 20-minute regrowth, unlimited separate vat totals and a last-visit record on marked wells. Keep the original specimen jars.

Harvest two wells five minutes apart. Only the first is ready at minute 20 and both at 25. Repeat after reload and accelerated cruise. Changing the sun or pausing cannot grow a well.

### 7.9 · Archive and landfall

Build the archive around its distant reflected light, old survey sheet and foil sample. Finish Sirocco with the intake log and luminous water. Let the player reach it directly, after exploring or out of order. Preserve the evidence without choosing endings or assigning moral scores.

### 7.10 · Chapter playtest

Package one review build with a fresh contract and optional approaches. Check the direct crossing, an investigative run and an out-of-order run. Ask what the player noticed, where they decided to turn, what they kept and when they felt lost. Leave story conclusions for discussion after playtesting.

## How to organize the work

1. **Plan together.** Define the visible outcome, save fields, source ownership, test fixture and a failure case. Keep the concept art separate from regression baselines.
2. **Build in parallel.** Give photography and the clipboard, physical discoveries and cabin art, and Resonance independent file ownership. One integration owner connects the camera, saves, controls, navigation and build packaging. Reuse this split for later sites, with one owner per shared model.
3. **Review independently.** Review code, visuals and performance against the same build. Capture the before and after views, entry and exit states, touch layouts and complete motion sequences. Check storage limits, frame costs, draw calls and asset sizes.
4. **Verify and deliver.** Fix findings and rerun affected checks, then the full game and study suites. Build hosted and standalone versions. Compare the packaged assets and test the offline file. Keep real-device observations separate from software-renderer measurements. Deliver one set of controls, checkpoints and known gaps for each review build.
