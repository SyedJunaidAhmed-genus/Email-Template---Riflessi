import { SKELETONS, type SkeletonId, type SkeletonMeta } from "./skeletons.ts";
import { SKINS, type Skin, type SkinId } from "./skins.ts";

export type GalleryBadge = "Highest signup rate" | "Most popular" | "Fastest to set up";

export type GalleryItem = {
  id: string;
  skeleton: SkeletonMeta;
  skin: Skin;
  badge: GalleryBadge | null;
  preselected: boolean;
};

const SKELETON_ORDER: SkeletonId[] = [
  "quiz_email",
  "game_email",
  "plain_email",
  "email_sms",
  "game_quiz_email_sms",
  "exit_offer",
];

const BADGE: Partial<Record<SkeletonId, GalleryBadge>> = {
  quiz_email: "Highest signup rate",
  game_email: "Most popular",
  plain_email: "Fastest to set up",
};

export function galleryItems(): GalleryItem[] {
  const items: GalleryItem[] = [];
  for (const skeletonId of SKELETON_ORDER) {
    const skeleton = SKELETONS.find((row) => row.id === skeletonId);
    if (!skeleton) continue;
    for (const skin of SKINS) {
      const first = items.length === 0;
      items.push({
        id: `${skeleton.id}:${skin.id}`,
        skeleton,
        skin,
        badge: skin.id === "studio" ? BADGE[skeleton.id] ?? null : null,
        preselected: first,
      });
    }
  }
  return items;
}

export function parseGalleryId(value: string): { skeletonId: SkeletonId; skinId: SkinId } | null {
  const [skeletonId, skinId] = value.split(":");
  const skeleton = SKELETONS.find((row) => row.id === skeletonId);
  const skin = SKINS.find((row) => row.id === skinId);
  if (!skeleton || !skin) return null;
  return { skeletonId: skeleton.id, skinId: skin.id };
}
