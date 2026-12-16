# The Long Crossing · Walker V2

An old survey vessel makes its way across a salt basin. From outside, the machine is the only moving landmark. From the pilot's seat, one small light on the horizon is enough to change course.

## Design authority

Use the [September capture](../references/original.png) and the original [Walker GLB](../../../public/desert-walker/assets/walker.glb) for proportions, hardware positions, joint axes, window spacing and the RaidGuild mark. The four studies derive from that capture. The side study adds a window and the paintings simplify the mark. Retain the modeled openings and the source insignia.

## Crosswind · primary direction

![A small orange Walker crosses a wide salt basin under a pale green sky](../references/crosswind.png)

The first thing you feel is sand in your teeth. Let the walker occupy about one quarter of the width on the first long shot. Leave the basin empty long enough for the eye to follow the thin exhaust plume all the way out of frame. Save the outpost reveal for a later ridge.

Draw on the solitude of Sable, FAR and Dune, the fine pen work of French science fiction comics and the angular shadow shapes of 1990s experimental animation. Use thin, broken contour lines where plates overlap. Group each material into two or three values. Cut a clear violet shadow across the pale salt. Fade the line weight with distance until the mesas are barely visible. Reserve hatching for undersides and wind-cut rock. In motion, check for shimmering ink on rivets and crawling paper grain.

Use Crosswind for composition and shading. Use Salt Light for close-up wear, Radio Watch for cabin lighting and Service Study for construction. Carry the same line treatment into the cabin.

### Sound and movement

[Listen to the 24-second synthesized sound study](../references/crosswind.mp3). The first gust establishes the size of the empty basin. The machine approaches, takes twelve steps at the original 1.2-second cadence, then fades behind another gust. This is a timing and texture sketch for later sound production.

Keep three distances audible. Far away, low wind lifts and falls across the pan. At arm's length, a diesel idle hunts slightly under load. At the ear, irregular grains strike glass and skip across metal. Let a dry hinge complain as the leg swings, then a padded low knock and a delayed loose-panel tick as weight settles. Vary the sound by joint. A parked vehicle should still feel alive.

In the cockpit, soften the wind, bring glass ticks and chassis resonance forward, and leave the radio silent until tuned. Drive gust direction, exhaust and blowing grit from one wind vector. Trigger weight sounds from foot contact. Check a full stride with the picture hidden and again with sound muted. Both should convey which movement carries weight.

## First sight of Sirocco · possible destination

![A small round airship hangs over a distant ring of palms](../references/sirocco.png)

Let the balloon appear above a bare ridge. A little later the spires clear the skyline. The final few steps bring a sliver of turquoise into view. Keep the crossing quiet. Give the player time to notice the water without a marker. A faint fragment of the oasis radio could reach the cab before the palms become visible.

This fifth concept combines Crosswind with the [original Sirocco view](../../../public/sirocco-oasis/sirocco-social.png). For a later distance test, start with the [airship](../../../public/sirocco-oasis/models/airship.glb), [spire](../../../public/sirocco-oasis/models/spire.glb) and [palm](../../../public/sirocco-oasis/models/palm-0.glb). The [Blender source](../../sirocco-oasis/blender/oasis-assets.blend) is available for silhouette adjustments. Test the reveal at driving height before deciding how much of the oasis to build.

## Salt Light

![Orange survey vessel taking a step on cracked salt](../references/salt-light.png)

At thumbnail scale, read the pressure hull, cream glass cage, rooftop dish and four rectangular feet. Keep negative space under the belly. Give the orange panels broad quiet centers. Collect wear around rivets, seams, access points and lower edges. Use steel highlights sparingly on moving parts.

Frame a low three-quarter view with room ahead of the nose. Put a single outpost beneath the horizon. Reduce each successive row of squared mesas in contrast. Keep the contact shadows crisp and the lifted foot visibly separated from its shadow. Dust should trace the release of weight.

## Radio Watch

![Patched leather seat, tape-wrapped wheel and salvaged radio beneath the sand-scoured dome](../references/radio-watch-weathered.png)

The cab has survived decades of field repairs. Carry the exterior orange enamel across the riveted dashboard. Collect corrosion along overlapping steel plates, pale sand in the glazing channels and grease around the steering shaft. Rub the lever back to bare metal where a hand grips it. Let one strip of sun through the scratched glass to pick out the map clips and the repair stitching.

Keep the horizon above the thin tape-wrapped wheel. Cluster mismatched instruments around one mechanical tachometer. Draw a fresh, correctly graduated scale for the working dial. Leave one vacant socket. Bolt the radio into a protective cage and hang its handset within reach. Give the tuning slit a weak amber glow. Preserve the lone beacon through the wiper arc.

For a later interaction study, tune the radio with one continuous drag or keyboard steps. Link needle motion and reception to the same value. Check that the knob remains reachable at narrow widths and the view stays still while tuning.

## Service Study

![Side view with isolated hinge, footpad and antenna details](../references/service-study.png)

Model the parts that affect silhouette or move independently. Use shared geometry for repeated fasteners and texture maps for chips, panel seams and salt bloom. Let the original hip and ankle pivots drive the new piston ends. Inspect full compression before adding hoses. Retain the characteristic slack loops under the hull.

## Working palette

| Surface | Starting color | Use |
| --- | --- | --- |
| Baked enamel | `#D87831` | Hull and leg guards |
| Bone | `#E8CFA3` | Glazing ribs and controls |
| Dust teal | `#719C99` | Day sky and distant haze |
| Graphite | `#403B36` | Hoses, soles and pivots |
| Twilight | `#504C71` | Distant mesas at dusk |
| Lamp amber | `#FFB554` | Instruments and beacon |

Check these colors under the renderer's actual lighting. Compare gameplay silhouettes against the September capture and use the paintings to judge mood. Only browser captures belong in automated image comparisons.

## Human scale · interior study

![Proposed walking deck and pilot station](../references/first-deck.png)

This cutaway explores a future layout. Use the dimensions below to block out the deck and test sightlines. The drawing is illustrative. The Phase 2 showroom displays the current fittings.

Adopt 1.5 metres per source unit for a trial with a 1.75 m occupant. The exported bounds are 8.896 × 4.796 × 6.09 source units including the feet and aerials. At the trial scale that gives a 13.34 × 7.19 × 9.14 m vehicle with a roughly 3.8 m diameter main barrel. Apply a single parent scale to the original assembly if importing into a metre-based scene. Keep the leg solver and joint coordinates local.

| Feature | Phase 2 at trial scale | Proposed blockout |
| --- | ---: | ---: |
| Wheel outside diameter | 0.75 m | 0.46 m |
| Seat cushion width | 0.66 m | 0.50 m |
| Seat cushion above cab floor | 0.27 m | 0.45 m |
| Pilot eye | Behind chair, offset toward center | Seated over cushion, looking past the wheel |
| Clear passage | Unbuilt | 0.85 m minimum along one side |

Build the first test deck at local Y 2.64–2.68 with the pilot platform near Y 2.96 and two shallow steps between them. At Y 2.66 the three service window centers sit around 1.62, 1.31 and 1.56 m above the main deck. Test the first and last with a standing eye at 1.62 m and the center one with a slight crouch. Replace the current opaque window inserts with real openings, bevel the reveals, and verify the passing landscape from inside the moving craft.

Try a short walk from the seat around the gear lever, down the steps, past the portholes to a side hatch between leg mounts. The stern carries the power module. Check the swept volume of all four legs before choosing a fold-down ladder location. Reserve a rear-facing camera for the blind spot. Evaluate the route with a human proxy before refining the interior fittings.
