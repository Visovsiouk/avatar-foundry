import { AspectRatio, ASPECT_RATIO_VALUES } from "@/lib/types";

// Detect closest aspect ratio from image dimensions
export function detectAspectRatio(width: number, height: number): AspectRatio {
  const ratio = width / height;
  let closest = ASPECT_RATIO_VALUES[0];
  let minDiff = Math.abs(ratio - closest.ratio);
  for (const c of ASPECT_RATIO_VALUES) {
    const diff = Math.abs(ratio - c.ratio);
    if (diff < minDiff) {
      minDiff = diff;
      closest = c;
    }
  }
  return closest.value;
}

// Item type options per category
export function getItemTypeOptions(cat: string): string[] {
  switch (cat) {
    case "held-weapon":
      return [
        "longsword", "shortsword", "greatsword", "broadsword", "bastard sword",
        "rapier", "scimitar", "katana", "dagger",
        "battle axe", "war axe", "greataxe", "hatchet",
        "war hammer", "mace", "flail", "morningstar",
        "spear", "halberd", "polearm", "javelin", "trident",
        "staff", "quarterstaff", "wand", "scepter",
        "longbow", "shortbow", "crossbow",
      ];
    case "shield":
      return ["round shield", "kite shield", "tower shield", "buckler", "heater shield"];
    case "worn-head":
      return ["plate helmet", "full helm", "open helm", "crown", "circlet", "hood", "wizard hat", "leather cap"];
    case "worn-body":
      return ["plate armor", "chain mail", "leather armor", "breastplate", "brigandine", "robe", "cloak", "tunic"];
    case "worn-hands":
      return ["plate gauntlets", "leather gloves", "bracers", "vambraces"];
    case "worn-feet":
      return ["plate boots", "leather boots", "greaves", "sabatons", "sandals"];
    case "accessory":
      return ["amulet", "necklace", "pendant", "ring", "bracelet", "belt", "sash", "cape", "earring"];
    default:
      return [];
  }
}

export function categoryLabel(c: string): string {
  const map: Record<string, string> = {
    "held-weapon": "Held Weapon",
    shield: "Shield",
    "worn-head": "Head Armor",
    "worn-body": "Body Armor",
    "worn-hands": "Hand Armor",
    "worn-feet": "Foot Armor",
    accessory: "Accessory",
  };
  return map[c] || c;
}

// Friendly label for grip quadrant with arrow
export function gripArrow(q: string): string {
  const map: Record<string, string> = {
    "top-left": "↖ top-left",
    "top-right": "↗ top-right",
    "bottom-left": "↙ bottom-left",
    "bottom-right": "↘ bottom-right",
  };
  return map[q] || q;
}
