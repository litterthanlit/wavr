import { resolveConfig } from "@wavr/core";
import { PRESET_CATALOG } from "@wavr/core/presets";
import type { GalleryRoom } from "./gallery";

/** The rooms, by preset id, in the order they are walked. An id the catalogue doesn't have is skipped. */
export const GALLERY_ROOM_IDS = [
  "aperture", "chamber", "cove", "halo", "iceVeil",
  "emberCove", "ganzfeld", "corona", "duskAperture", "lightWall",
] as const;

/** The programme: every listed preset the catalogue has, resolved to an engine state. */
export function galleryRooms(): GalleryRoom[] {
  const rooms: GalleryRoom[] = [];
  for (const id of GALLERY_ROOM_IDS) {
    const entry = PRESET_CATALOG.find((preset) => preset.id === id);
    if (entry) rooms.push({ id: entry.id, name: entry.name, state: { ...resolveConfig(entry.config), builtinOnly: true } });
  }
  return rooms;
}
