/**
 * Pure naming rules for PokeBedrock assets. Nothing in this file touches
 * Blockbench or the file system so the rules stay easy to reason about.
 *
 * Model identifier:  [male_|female_]<species>[_<skin>]
 * Texture name:      [male_|female_][shiny_]<species>[_<skin>]
 * Animation name:    animation.<species>[_<skin>].<clip>
 */
import { findClosestStrings } from "./util";

export const GENDERS = ["male", "female"] as const;
export type Gender = (typeof GENDERS)[number];

/** Mirrors `PokemonAnimationTypes` in the resource pack. */
export const ANIMATION_CLIPS = [
  "flying",
  "ride_flying",
  "air_idle",
  "swimming",
  "water_idle",
  "walking",
  "ground_idle",
  "sleeping",
  "blink",
  "attack",
  "faint"
] as const;

export const REQUIRED_ANIMATION_CLIPS: readonly string[] = [
  "ground_idle",
  "walking",
  "sleeping",
  "attack",
  "faint",
  "water_idle",
  "swimming"
];

/** Artist typos the resource pack generator already treats as a canonical clip. */
export const CLIP_ALIASES: Record<string, string> = {
  gound_idle: "ground_idle",
  sleep: "sleeping",
  swim: "swimming",
  swiming: "swimming",
  watter_idle: "water_idle",
  ground_walk: "walking",
  fainted: "faint",
  fly_idle: "air_idle",
  random_blink: "blink",
  in_water_idle: "water_idle",
  ground_idle_in_water: "water_idle"
};

export interface ParsedModelId {
  gender?: Gender;
  species: string;
  skin?: string;
  /** `<species>` or `<species>_<skin>`: the id textures and animations are named after. */
  base: string;
}

export function parseModelIdentifier(identifier: string): ParsedModelId {
  const genderMatch = identifier.match(/^(male|female)_(.+)$/);
  const gender = genderMatch?.[1] as Gender | undefined;
  const rest = genderMatch ? genderMatch[2] : identifier;
  const separator = rest.indexOf("_");
  const species = separator === -1 ? rest : rest.slice(0, separator);
  const skin = separator === -1 ? undefined : rest.slice(separator + 1);
  return { gender, species, skin, base: skin ? `${species}_${skin}` : species };
}

export function buildModelIdentifier(parsed: Omit<ParsedModelId, "base">) {
  const base = parsed.skin ? `${parsed.species}_${parsed.skin}` : parsed.species;
  return parsed.gender ? `${parsed.gender}_${base}` : base;
}

/** Cleans up casing, separators and a stray `geometry.` prefix or `shiny_` token. */
export function normalizeIdentifier(identifier: string): string {
  return identifier
    .trim()
    .toLowerCase()
    .replace(/^geometry\./, "")
    .replace(/[\s\-.]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .replace(/^((?:male|female)_)?shiny_/, "$1");
}

/** True when the identifier is shaped like `[male_|female_]<species>[_<skin>]`. */
export function hasValidIdentifierShape(identifier: string): boolean {
  return /^(?:(?:male|female)_)?[a-z0-9]+(?:_[a-z0-9]+)?$/.test(identifier);
}

/**
 * Candidate identifiers for a species that is not in the Pokémon list. Joining
 * an over-split species ("mr_mime") is tried before fuzzy matching.
 */
export function suggestIdentifiers(
  identifier: string,
  validSpecies: string[],
  count = 3
): string[] {
  const parsed = parseModelIdentifier(identifier);
  const species = new Set(validSpecies);
  const suggestions: string[] = [];

  const joined = parsed.skin ? `${parsed.species}${parsed.skin}` : "";
  if (joined && species.has(joined))
    suggestions.push(buildModelIdentifier({ gender: parsed.gender, species: joined }));

  for (const { string } of findClosestStrings(parsed.species, validSpecies, count)) {
    const candidate = buildModelIdentifier({ ...parsed, species: string });
    if (!suggestions.includes(candidate)) suggestions.push(candidate);
  }
  return suggestions.slice(0, count);
}

export function stripImageExtension(name: string): string {
  return name.replace(/\.(png|tga|jpg|jpeg)$/i, "");
}

export function textureFileName(
  base: string,
  gender: Gender | undefined,
  shiny: boolean
): string {
  return `${gender ? `${gender}_` : ""}${shiny ? "shiny_" : ""}${base}`;
}

/**
 * Rebuilds a texture name into its canonical `[gender_][shiny_]<base>` form.
 * Handles casing, `.png` suffixes, swapped `shiny_`/gender order and small
 * typos in the species/skin part. Returns undefined when it cannot be mapped.
 */
export function fixTextureName(raw: string, base: string): string | undefined {
  const tokens = stripImageExtension(raw.trim())
    .toLowerCase()
    .replace(/[\s\-]+/g, "_")
    .split("_")
    .filter(Boolean);

  let gender: Gender | undefined;
  let shiny = false;
  while (tokens.length > 1) {
    const token = tokens[0];
    if (token === "shiny" && !shiny) shiny = true;
    else if ((token === "male" || token === "female") && !gender) gender = token;
    else break;
    tokens.shift();
  }

  const remainder = tokens.join("_");
  if (remainder !== base) {
    const [closest] = findClosestStrings(remainder, [base], 1);
    if (!closest || closest.distance > 2) return undefined;
  }
  return textureFileName(base, gender, shiny);
}

export interface NamingReport {
  errors: string[];
  warnings: string[];
  /** Old name → new name for every item that can be fixed by renaming. */
  renames: Map<string, string>;
}

export function checkTextureNames(
  names: string[],
  model: ParsedModelId
): NamingReport {
  const report: NamingReport = { errors: [], warnings: [], renames: new Map() };
  const present = new Set<string>();
  const canonicalNames = new Set<string>();
  for (const gender of [undefined, ...GENDERS])
    for (const shiny of [false, true])
      canonicalNames.add(textureFileName(model.base, gender, shiny));

  const claimed = new Set(names.filter((n) => canonicalNames.has(n)));
  for (const name of names) {
    if (canonicalNames.has(name)) {
      present.add(name);
      continue;
    }
    const fixed = fixTextureName(name, model.base);
    if (fixed && !claimed.has(fixed)) {
      claimed.add(fixed);
      present.add(fixed);
      report.renames.set(name, fixed);
      report.errors.push(`Texture "${name}" is misnamed, expected "${fixed}".`);
    } else {
      report.errors.push(
        `Unexpected texture "${name}". Textures must be named ` +
          `"[male_|female_][shiny_]${model.base}".`
      );
    }
  }

  const has = (gender: Gender | undefined, shiny: boolean) =>
    present.has(textureFileName(model.base, gender, shiny));

  for (const shiny of [false, true]) {
    const label = shiny ? "shiny" : "normal";
    // Skin shiny textures are only needed when the skin declares `shiny_texture`.
    const target = shiny && model.skin ? report.warnings : report.errors;

    if (model.gender) {
      if (!has(model.gender, shiny))
        target.push(
          `Missing ${label} ${model.gender} texture. Expected "${textureFileName(model.base, model.gender, shiny)}.png".`
        );
    } else if (!has(undefined, shiny) && !(has("male", shiny) && has("female", shiny))) {
      target.push(
        `Missing ${label} texture. Expected "${textureFileName(model.base, undefined, shiny)}.png"` +
          ` (or both "${textureFileName(model.base, "male", shiny)}.png" and "${textureFileName(model.base, "female", shiny)}.png" for gender differences).`
      );
    }
  }
  return report;
}

/** Splits `animation.<id>.<clip>` into its clip, tolerating a missing or wrong id. */
function extractClip(name: string): string {
  const full = name.match(/^animation\.[^.]+\.(.+)$/i);
  if (full) return full[1];
  return name.split(".").pop() ?? name;
}

export function canonicalClip(clip: string): string {
  const lower = clip.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return CLIP_ALIASES[lower] ?? lower;
}

export function checkAnimationNames(
  names: string[],
  model: ParsedModelId
): NamingReport {
  const report: NamingReport = { errors: [], warnings: [], renames: new Map() };
  const ownPrefix = `animation.${model.base}.`;
  // A skin that only changes the model reuses the species' own animations.
  const acceptedPrefixes = model.skin
    ? [ownPrefix, `animation.${model.species}.`]
    : [ownPrefix];
  const knownClips = ANIMATION_CLIPS as readonly string[];

  const finalNames = new Set(
    names.filter((n) => acceptedPrefixes.some((p) => n.startsWith(p)))
  );
  const clips = new Set<string>();

  if (names.length === 0) {
    (model.skin ? report.warnings : report.errors).push(
      "No animations found for the current model."
    );
    return report;
  }

  for (const name of names) {
    const prefix = acceptedPrefixes.find((p) => name.startsWith(p));
    const rawClip = prefix ? name.slice(prefix.length) : extractClip(name);
    const canonical = canonicalClip(rawClip);
    // Custom clips (e.g. "spoon_bend") keep their own spelling, only known clips are normalized.
    const clip = knownClips.includes(canonical) ? canonical : rawClip;
    const expected = `${prefix ?? ownPrefix}${clip}`;

    if (name === expected) {
      clips.add(clip);
    } else if (!finalNames.has(expected)) {
      finalNames.add(expected);
      clips.add(clip);
      report.renames.set(name, expected);
      report.errors.push(`Animation "${name}" is misnamed, expected "${expected}".`);
    } else {
      report.warnings.push(`Animation "${name}" duplicates "${expected}".`);
    }

    if (!knownClips.includes(clip))
      report.warnings.push(
        `Unknown animation "${clip}". Valid animations: ${knownClips.join(", ")}.`
      );
  }

  if (!model.skin)
    for (const clip of REQUIRED_ANIMATION_CLIPS)
      if (!clips.has(clip))
        report.errors.push(`Missing required animation: "${clip}".`);

  return report;
}

/** True when the animations are named after the skin (not the base species). */
export function hasOwnAnimations(names: string[], model: ParsedModelId): boolean {
  return names.some((n) => n.startsWith(`animation.${model.base}.`));
}
