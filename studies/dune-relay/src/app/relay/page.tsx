import type { Metadata } from "next";
import RelayPrototype from "@/game/experiments/RelayPrototype";

export const metadata: Metadata = { title: "Relay Playtest", robots: { index: false } };

export default function RelayPage() { return <RelayPrototype />; }
