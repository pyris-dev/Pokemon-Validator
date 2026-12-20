import { ToastColors } from "./const";
import {
  hasOwnAnimations,
  parseModelIdentifier,
  stripImageExtension,
  type ParsedModelId
} from "./naming";
import {
  animationsPath,
  customizationReminders,
  modelsPath,
  pokebedrockResPath,
  pokemonJsonPath,
  texturesPath
} from "./pack";
import { exists, readFile, showToast, writeFileSafe } from "./util";
import { ProjectValidator } from "./validator";

interface SavedFile {
  path: string;
  overwritten: boolean;
}

/** Writes a file and records whether it replaced an existing one. */
function save(filePath: string, data: string | Buffer): SavedFile {
  const overwritten = exists(filePath);
  writeFileSafe(filePath, data);
  return { path: filePath, overwritten };
}

// === Main Export Function ===
export async function exportProject() {
  if (!(await ProjectValidator.validate())) return;

  if (!exists(pokebedrockResPath)) {
    console.error(`Failed to Find Resource Pack at ${pokebedrockResPath}`);
    showToast(
      `Failed to Find Resource Pack at ${pokebedrockResPath}`,
      ToastColors.Error
    );
    return;
  }

  try {
    const model = parseModelIdentifier(Project!.model_identifier);
    const files: SavedFile[] = [];

    // Export model, textures, and animations
    files.push(await exportModel(model));
    files.push(...(await exportTextures(model)));
    const animationFile = await exportAnimations(model);
    if (animationFile) files.push(animationFile);
    showToast("Project files exported successfully!");

    // Edit the pokemon.json file to include the new model
    const jsonFile = await editPokemonJson(model);
    if (jsonFile) files.push(jsonFile);

    const reminders = customizationReminders(
      model,
      Project!.textures.map((t) => stripImageExtension(t.name))
    );
    if (!animationFile)
      reminders.push(
        `Animations were not exported: this skin reuses the animations of "${model.species}".`
      );

    // Remove the development resource pack path from the file paths for display purposes
    const base = PathModule.join(pokebedrockResPath);
    promptCompletion(
      files.map(
        (file) =>
          file.path.replace(base, ".") +
          (file.overwritten ? " (overwritten)" : "")
      ),
      reminders
    );
  } catch (err) {
    console.error("Export error:", err);
    showToast("An error occurred during export.", ToastColors.Error);
  }
}

export function promptCompletion(
  savedFiles: string[],
  reminders: string[] = []
) {
  new Dialog("export-complete", {
    title: "Export Complete",
    lines: [
      "<h2>Export Complete</h2>",
      "<hr>",
      ...(reminders.length > 0
        ? [
            "<b>Reminders:</b>",
            `<ul>${reminders.map((r) => `<li>${r}</li>`).join("")}</ul>`
          ]
        : []),
      "<p>Press the button below to run the following command and generate all the entity files.</p>",
      "<br>",
      "<code>npm run generatePokemonFiles</code>",
      "<br>",
      "<br>",
      "<b>Saved/Modified Files:</b>",
      "<br>",
      `<ul>${savedFiles.map((file) => `<li>${file}</li>`).join("")}</ul>`
    ],
    buttons: ["Run Command", "Close"],
    onConfirm: () => {
      const command = `start cmd /c "cd /d \"${pokebedrockResPath}\" && npm run generatePokemonFiles"`;
      const exec = require("child_process", { optional: false }).exec;

      try {
        //@ts-ignore
        exec(command);
      } catch (error: any) {
        console.error("Command failed:", error);
        showToast(
          "An error occurred during generation.\n" + error.message,
          "#cc0202"
        );
      }
    }
  }).show();
}

// === JSON Editor ===
/**
 * Registers the species in `pokemonWithModels`. Gendered models and skins belong
 * to their species, so only the species id is listed.
 */
export async function editPokemonJson(
  model: ParsedModelId
): Promise<SavedFile | undefined> {
  const content = readFile(pokemonJsonPath);
  const json = JSON.parse(content);
  if (!json["pokemonWithModels"]) json["pokemonWithModels"] = [];
  if (json["pokemonWithModels"].includes(model.species)) return undefined;

  json["pokemonWithModels"].push(model.species);
  // Match the pack's formatting (tabs, CRLF, trailing newline) to keep diffs small.
  const formatted = JSON.stringify(json, null, "\t").replace(/\n/g, "\r\n");
  return save(pokemonJsonPath, formatted + "\r\n");
}

// === Animation Export ===
/**
 * Exports the animations to `<species>/<id>.animation.json`. A skin that reuses
 * the species' animations has no animation file of its own, so it is skipped.
 */
export async function exportAnimations(
  model: ParsedModelId
): Promise<SavedFile | undefined> {
  const animations = Project!.animations;
  if (model.skin && !hasOwnAnimations(animations.map((a) => a.name), model))
    return undefined;

  const obj = {
    format_version: "1.10.0",
    animations: {}
  };

  for (const animation of animations) {
    const data = await animation.compileBedrockAnimation();
    obj.animations[animation.name] = data;
  }

  const filePath = PathModule.join(
    animationsPath,
    model.species,
    `${model.base}.animation.json`
  );
  return save(filePath, JSON.stringify(obj, null, 2));
}

// === Texture Export ===
export async function exportTextures(
  model: ParsedModelId
): Promise<SavedFile[]> {
  const saved: SavedFile[] = [];

  for (const texture of Project!.textures) {
    const dataURL = texture.getDataURL();
    const base64 = dataURL.split(",")[1];
    const buffer = Buffer.from(base64, "base64");

    const filePath = PathModule.join(
      texturesPath,
      model.species,
      `${stripImageExtension(texture.name)}.png`
    );
    saved.push(save(filePath, buffer));
  }

  return saved;
}

/**
 * Export the project model to `<species>/<id>.geo.json`.
 * @returns The saved file.
 */
export async function exportModel(model: ParsedModelId): Promise<SavedFile> {
  const data = await Codecs.bedrock.compile();
  const filePath = PathModule.join(
    modelsPath,
    model.species,
    `${Project!.model_identifier}.geo.json`
  );

  return save(filePath, data);
}
