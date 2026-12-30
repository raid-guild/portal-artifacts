import type { Region } from "./save";
import { MOUNT_MOLOCH_STORY } from "./mountMolochStory";

export type ChapterFinale = { source?: `/${string}`; poster: `/${string}`; caption: string; label: string; backdrop?: `/${string}`; silent?: true };

function chapterFilm(stem: string, backdrop: `/${string}`, caption: string, label: string, silent?: true): ChapterFinale {
  return { source: `/cinematics/${stem}.mp4`, poster: `/cinematics/${stem}-poster.webp`, backdrop, caption, label, silent };
}

// Retained arrival media for asset inventory. Campaign travel opens the destination map.
export const CHAPTER_ARRIVALS = {
  skyPoint: chapterFilm("sky-point-arrival", "/sky-point-castle.webp",
    "Raida follows the wind to Sky Point Castle. A warning never made it past the relay.",
    "Arrival at Sky Point Castle"),
  observatory: chapterFilm("mountain-observatory-arrival", "/mountain-observatory.webp",
    "The balloon descends toward the copper domes. The Restorer wakes an old instrument.",
    "Arrival at Mountain Observatory"),
  waterfall: chapterFilm("waterfall-arrival", "/waterfall.webp",
    "The Restorer follows the backed-up channel down to the Waterfall works.",
    "Arrival at Waterfall Station"),
  gatesOfMoloch: chapterFilm("gates-of-moloch-arrival", "/gates-of-moloch.webp",
    "The exposed road leads to Moloch, where the Warden is still receiving conflicting orders.",
    "Arrival at the Gates of Moloch"),
};

// A chapter gets a replay action when its closing film has been released.
export const CHAPTER_FINALES: Partial<Record<Region, ChapterFinale>> = {
  skyPoint: chapterFilm("sky-point-mountain-signal", "/sky-point-castle.webp",
    "Raida recovers the missing warning. The Waterfall station received none of the castle’s release orders.",
    "Queen Raida recovers the mountain signal", true),
  observatory: chapterFilm("observatory-waterfall-descent", "/mountain-observatory.webp",
    "The Restorer wakes the machinery. Water descends, then pools behind the silent Waterfall works.",
    "The reopened channel descends toward the Waterfall station", true),
  waterfall: chapterFilm("waterfall-gates-route", "/waterfall.webp",
    "The cascade runs again. An old road behind the water leads to the Gates of Moloch.",
    "The restored cascade reveals the road to Moloch", true),
  gatesOfMoloch: chapterFilm("gates-lava-pool-passage", "/gates-of-moloch.webp",
    "The gate orders align. Beyond the opening, the road descends toward the Lava Pool.",
    "The Gates of Moloch open toward the Lava Pool", true),
  mountMoloch: {
    source: "/cinematics/moloch-water-returns.mp4",
    poster: "/cinematics/moloch-water-returns-poster.webp",
    backdrop: "/mount-moloch-heart.webp",
    caption: MOUNT_MOLOCH_STORY.finaleCaption,
    label: "Water returns to the kingdom from Moloch’s Heart",
    silent: true,
  },
  balloon: { source: "/cinematics/balloon-cloud-ascent.mp4", poster: "/cinematics/balloon-cloud-ascent-poster.webp", caption: "The landing relays agree. The airship rises toward Queen Raida's cloud domain.", label: "The airship ascends from the twin towers into the clouds" },
  raida: { source: "/cinematics/raida-skyway-opens.mp4", poster: "/cinematics/raida-skyway-opens-poster.webp", caption: "The shared signal steadies, and the skyway opens toward Sky Point Castle.", label: "Queen Raida's skyway opens toward Sky Point Castle" },
  collection: { source: "/cinematics/collection-airship-takeoff.mp4", poster: "/cinematics/collection-airship-takeoff-poster.webp", caption: "The reservoirs are full. The airship lifts toward the twin towers.", label: "The airship takes off from the Collection Station" },
  river: { source: "/cinematics/river-upstream-journey.mp4", poster: "/cinematics/river-upstream-journey-poster.webp", caption: "The repair boat heads upstream toward the water collection station.", label: "The repair boat heads upstream along the river" },
  castle: { source: "/cinematics/castle-upstream-departure.mp4", poster: "/cinematics/castle-upstream-departure-poster.webp", caption: "The upstream route opens. The raid’s journey will continue.", label: "The boat departs Castle Island for the upstream route" },
  town: { source: "/cinematics/town-market-opens.mp4", poster: "/cinematics/town-market-opens-poster.webp", caption: "The market opens. The next delivery crosses to Castle Island.", label: "The Town market opens for deliveries" },
  farmland: { source: "/cinematics/farmland-harvest.mp4", poster: "/cinematics/farmland-harvest-poster.webp", caption: "The seed stores open. The harvest convoy can move again.", label: "The farmland harvest route opens" },
  gatehouse: { source: "/cinematics/gatehouse-crossing.mp4", poster: "/cinematics/gatehouse-crossing-poster.webp", caption: "The bridge opens. The road carries on into farmland.", label: "The gate rises and the bridge opens into farmland" },
  caravan: { source: "/cinematics/caravan-departure.mp4", poster: "/cinematics/caravan-departure-poster.webp", caption: "The beacon lights the path. The walkers depart for the river.", label: "The walker train departs for the river" },
  oasis: { source: "/cinematics/oasis-awakens.mp4", poster: "/cinematics/oasis-awakens-poster.webp", caption: "The pump house wakes. Water crosses the oasis.", label: "The pump house comes to life" },
};
