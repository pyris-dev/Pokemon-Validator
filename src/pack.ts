import type { ParsedModelId } from "./naming";
import { fs } from "./runtime";
import { exists, readFile } from "./util";

const minecraftPath = `%APPDATA%/Minecraft Bedrock/Users/Shared/games/com.mojang`;
export const pokebedrockResPath = `${minecraftPath}/development_resource_packs/pokebedrock-res`;
export const pokemonJsonPath = `${pokebedrockResPath}/pokemon.json`;
export const customizationsPath = `${pokebedrockResPath}/scripts/data/customizations.ts`;

const subpack3d = `${pokebedrockResPath}/subpacks/3d`;
export const texturesPath = `${subpack3d}/textures/entity/pokemon`;
export const animationsPath = `${subpack3d}/animations/pokemon`;
export const modelsPath = `${subpack3d}/models/entity/pokemon`;

const remotePokemonJsonUrl =
  "https://git.pokebedrock.com/pokebedrock/pokebedrock-res/raw/branch/main/pokemon.json";

const validPokemonIdentifiers: Set<string> = new Set();

/**
 * Returns the valid Pokémon species ids. Prefers the local resource pack (so a
 * newly added species is known) and falls back to the published pokemon.json.
 */
export async function getValidPokemonIdentifiers(): Promise<Set<string>> {
  if (validPokemonIdentifiers.size > 0) return validPokemonIdentifiers;

  const addKeys = (json: { pokemon?: Record<string, unknown> }) => {
    if (!json?.pokemon) throw new Error("Invalid JSON structure");
    Object.keys(json.pokemon).forEach((key) => validPokemonIdentifiers.add(key));
  };

  try {
    if (fs && exists(pokemonJsonPath)) addKeys(JSON.parse(readFile(pokemonJsonPath)));
  } catch (err) {
    console.error("Failed to read local pokemon.json", err);
  }
  if (validPokemonIdentifiers.size > 0) return validPokemonIdentifiers;

  try {
    const response = await fetch(remotePokemonJsonUrl);
    addKeys((await response.json()) as { pokemon?: Record<string, unknown> });
  } catch (err) {
    console.error("Failed to fetch pokemon.json", err);
  }
  return validPokemonIdentifiers;
}

/**
 * Checks the pack's customizations.ts for the entries a gendered model or a
 * skin needs. The file is TypeScript, so this is a text heuristic that only
 * produces reminders.
 */
export function customizationReminders(
  model: ParsedModelId,
  textureNames: string[]
): string[] {
  if (!fs || !exists(customizationsPath)) return [];
  const source = readFile(customizationsPath);

  const entry = new RegExp(`^ {2}"?${model.species}"?\\s*:\\s*\\{`, "m").exec(source);
  let block = "";
  if (entry) {
    const rest = source.slice(entry.index + entry[0].length);
    const next = rest.search(/^ {2}"?\w+"?\s*:\s*\{/m);
    block = next === -1 ? rest : rest.slice(0, next);
  }

  const reminders: string[] = [];
  const genderTextures = textureNames.some((n) => /^(male|female)_/.test(n));
  if (model.gender || genderTextures) {
    const needed = model.gender ? '"model"' : '"texture"';
    const declared = /genderDifferences\s*:\s*\[([^\]]*)\]/.exec(block)?.[1] ?? "";
    const satisfied = model.gender
      ? declared.includes('"model"')
      : declared.includes('"texture"') || declared.includes('"model"');
    if (!satisfied)
      reminders.push(
        `Add genderDifferences: [${needed}] for "${model.species}" in scripts/data/customizations.ts.`
      );
  }
  if (model.skin && !new RegExp(`\\b${model.skin}\\s*:`).test(block))
    reminders.push(
      `Add a "${model.skin}" skin for "${model.species}" in scripts/data/customizations.ts.`
    );
  return reminders;
}
