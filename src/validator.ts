import { findClosestStrings } from "./util";

/**
 * Validates the current project.
 * Checks if a valid project is open, formatted for Bedrock, has a valid identifier,
 * the identifier exists in the global Pokémon data, and textures and animations are present.
 * @returns {Promise<boolean>} True if the project is valid, false otherwise.
 */
export async function validateProject(): Promise<boolean> {
  if (!checkIfProject()) return false;
  if (!checkModelFormat()) return false;
  if (!checkIfModelIdentifierExists()) return false;

  const identifier = Project!.model_identifier;

  try {
    const dataUrl =
      "https://raw.githubusercontent.com/smell-of-curry/pokebedrock-res/main/pokemon.json";
    const response = await fetch(dataUrl);
    const json = (await response.json()) as { pokemon: Record<string, any> };
    const keys = Object.keys(json.pokemon);

    // Check if model identifier exists in global Pokémon list
    if (!keys.includes(identifier)) {
      const similar = findClosestStrings(identifier, keys, 3);
      Blockbench.showToastNotification({
        text: `"${identifier}" is not a valid Pokémon identifier.${
          similar.length
            ? ` Did you mean: ${similar.map((s) => `"${s.string}"`).join(", ")}?`
            : ""
        }`,
        color: "#cc0202",
      });
      return false;
    }
  } catch (err) {
    console.error("Failed to fetch pokemon.json", err);
    Blockbench.showToastNotification({
      text: "Failed to validate identifier. Could not fetch external data.",
      color: "#cc0202",
    });
    return false;
  }

  if (!checkTextures()) return false;
  if (!checkAnimations()) return false;

  Blockbench.showToastNotification({
    text: "All checks passed! This Pokémon model is valid.",
    color: "#00cc00",
  });
  return true;
}

/**
 * Checks if a project is currently open.
 */
export function checkIfProject(): boolean {
  if (!Project) {
    Blockbench.showToastNotification({
      text: "You need to open a project first!",
      color: "#cc0202",
    });
    return false;
  }
  return true;
}

/**
 * Checks if the model format is Bedrock.
 */
export function checkModelFormat(): boolean {
  if (Format.id !== "bedrock") {
    Blockbench.showToastNotification({
      text: `This can only be run on a Bedrock model, not "${Format.id}"`,
      color: "#cc0202",
    });
    return false;
  }
  return true;
}

/**
 * Ensures the model has a non-empty identifier.
 */
export function checkIfModelIdentifierExists(): boolean {
  const identifier = Project!.model_identifier;
  if (!identifier || identifier.length < 1) {
    Blockbench.showToastNotification({
      text: "No Model Identifier Found.",
      color: "#cc0202",
    });
    return false;
  }
  return true;
}

/**
 * Validates texture naming and presence.
 * Looks for optional gender prefix, optional shiny, identifier, optional suffix, and extension.
 * @param requiresShiny Whether a shiny texture is required.
 */
export function checkTextures(requiresShiny: boolean = true): boolean {
  const identifier = Project!.model_identifier;
  const textures = Project!.textures;

  // Match gendered, shiny, and variant texture patterns optionally
  const regex = new RegExp(
    `^(?:female|male)?_?(?:shiny_)?(${identifier})(?:_([a-z0-9]+))?(?:\\.[a-z0-9]+)?$`
  );

  let hasNormal = false;
  let hasShiny = false;

  for (const tex of textures) {
    const match = tex.name.match(regex);
    if (match) {
      if (tex.name.includes("shiny_")) {
        hasShiny = true;
      } else {
        hasNormal = true;
      }
      if ((hasNormal && hasShiny) || (!requiresShiny && hasNormal)) break;
    }
  }

  // Feedback for missing texture types
  if (!hasNormal) {
    Blockbench.showToastNotification({
      text: `No normal texture found for "${identifier}". Expected "${identifier}.png" or similar.`,
      color: "#cc0202",
    });
  }

  if (requiresShiny && !hasShiny) {
    Blockbench.showToastNotification({
      text: `No shiny texture found for "${identifier}". Expected "shiny_${identifier}.png" or similar.`,
      color: "#cc0202",
    });
  }

  return hasNormal && (hasShiny || !requiresShiny);
}

/**
 * Validates animations for the model.
 * Ensures correct naming, required animations, and reports unnecessary extras.
 */
export function checkAnimations(): boolean {
  const requiredAnimations: Record<string, boolean> = {
    ground_idle: true,
    walking: true,
    sleeping: true,
    attack: true,
    faint: true,
    water_idle: true,
    air_idle: false,
    flying: false,
    swimming: true,
    blink: true,
  };

  const identifier = Project!.model_identifier;
  const animations = Animator.animations;

  if (animations.length === 0) {
    Blockbench.showToastNotification({
      text: "No animations found for the current model.",
      color: "#cc0202",
    });
    return false;
  }

  // Ensure animations follow naming convention
  const improperlyNamed = animations.filter(
    (anim) => !anim.name.startsWith(`animation.${identifier}.`)
  );

  if (improperlyNamed.length > 0) {
    improperlyNamed.forEach((anim) => {
      Blockbench.showToastNotification({
        text: `Animation "${anim.name}" must start with "animation.${identifier}."`,
        color: "#cc0202",
      });
    });
    return false;
  }

  // Remove prefix for easier comparison
  const strippedNames = animations.map((a) =>
    a.name.replace(`animation.${identifier}.`, "")
  );

  // Find required but missing animations
  const missing = Object.entries(requiredAnimations)
    .filter(([name, required]) => required && !strippedNames.includes(name))
    .map(([name]) => name);

  if (missing.length > 0) {
    missing.forEach((anim) => {
      const suggestion = strippedNames.find((a) =>
        a.toLowerCase().includes(anim.toLowerCase())
      );
      Blockbench.showToastNotification({
        text: suggestion
          ? `Missing required animation: "${anim}". Did you mean "${suggestion}"?`
          : `Missing required animation: "${anim}".`,
        color: "#cc0202",
      });
    });
    return false;
  }

  // Warn about unneeded animations
  const knownNames = Object.keys(requiredAnimations);
  const extras = strippedNames.filter((name) => !knownNames.includes(name));

  if (extras.length > 0) {
    Blockbench.showToastNotification({
      text: `Unnecessary animations found: ${extras.join(", ")}`,
      color: "#FFA500",
    });
  }

  return true;
}
