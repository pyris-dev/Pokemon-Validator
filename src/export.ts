import { writeFileSafe } from "./util";
import { validateProject } from "./validator";

// === Path Setup ===
const appDataRoaming = process.env.APPDATA ?? "";
const appDataLocal = appDataRoaming.replace(/\\Roaming$/, "\\Local");
const minecraftPath = `${appDataLocal}/Packages/Microsoft.MinecraftUWP_8wekyb3d8bbwe/LocalState/games/com.mojang`;
const devResourcesPath = `${minecraftPath}/development_resource_packs`;
const pokebedrockResPath = `${devResourcesPath}/pokebedrock-res`;

// === Utilities ===
function log(tag: string, message: string) {
  console.log(`[${tag}] ${message}`);
}

function showToast(text: string, color = "#00cc00") {
  Blockbench.showToastNotification({ text, color });
}

function pathJoin(...parts: string[]) {
  return parts.join("/").replace(/\\/g, "/");
}

// === Main Export Function ===
export async function exportProject() {
  if (!(await validateProject())) return;

  const missingPath = getMissingPath();
  if (missingPath) {
    console.error("Missing path:", missingPath);
    showToast(missingPath, "#cc0202");
    return;
  }

  try {
    await exportModel();
    await exportTextures();
    await exportAnimations();
    showToast("Project files exported successfully!");

    await editPokemonJson();
    await askGenerateCommand();
  } catch (err) {
    console.error("Export error:", err);
    showToast("An error occurred during export.", "#cc0202");
  }
}

function getMissingPath(): string | null {
  if (!fs.existsSync(minecraftPath)) {
    return "Minecraft path not found. Please check your installation.";
  }
  if (!fs.existsSync(devResourcesPath)) {
    return "Development resources path not found.";
  }
  if (!fs.existsSync(pokebedrockResPath)) {
    return `Pokebedrock resource pack not found. Install it at ${pokebedrockResPath} or create it manually.`;
  }
  return null;
}

// === Command Runner ===
export async function askGenerateCommand() {
  const form = new Dialog("ask-to-generate-pokemon", {
    title: "Generate Pokémon Files",
    lines: ["Do you want to generate the Pokémon files?"],
    buttons: ["Yes", "No"],
    async onConfirm() {
      showToast('Running "npm run generatePokemonFiles"...\nPlease wait.');

      const command = `start cmd /c "cd /d \"${pokebedrockResPath}\" && npm run generatePokemonFiles"`;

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
    },
  });

  form.show();
}

// === JSON Editor ===
export async function editPokemonJson() {
  const modelId = Project!.model_identifier;
  const filePath = pathJoin(pokebedrockResPath, "pokemon.json");

  if (!fs.existsSync(filePath)) {
    console.warn(`[editPokemonJson] Missing file: ${filePath}`);
    return;
  }

  const content = fs.readFileSync(filePath, "utf-8");
  const json = JSON.parse(content);
  if (!json["pokemonWithModels"]) json["pokemonWithModels"] = [];

  if (!json["pokemonWithModels"].includes(modelId)) {
    json["pokemonWithModels"].push(modelId);
    writeFileSafe(filePath, JSON.stringify(json, null, "\t"));
    log("editPokemonJson", `Added ${modelId} to pokemonWithModels`);
  } else {
    log("editPokemonJson", `${modelId} already exists in list.`);
  }
}

// === Animation Export ===
export async function exportAnimations() {
  const modelId = Project!.model_identifier;
  const filePath = pathJoin(
    pokebedrockResPath,
    "animations/entity/pokemon",
    `${modelId}.animation.json`
  );

  const obj = {
    format_version: "1.8.0",
    animations: {},
  };

  for (const animation of Project!.animations) {
    const data = await animation.compileBedrockAnimation();
    obj.animations[animation.name] = data;
  }

  writeFileSafe(filePath, JSON.stringify(obj, null, 2));
  log("exportAnimations", `Animations exported to ${filePath}`);
}

// === Texture Export ===
export async function exportTextures() {
  const modelId = Project!.model_identifier;

  for (const texture of Project!.textures) {
    const dataURL = await texture.getDataURL();
    const base64 = dataURL.split(",")[1];
    const buffer = Buffer.from(base64, "base64");

    const filePath = pathJoin(
      pokebedrockResPath,
      "textures/entity/pokemon",
      modelId,
      `${texture.name}.png`
    );
    writeFileSafe(filePath, buffer);
    log("exportTextures", `Texture exported to ${filePath}`);
  }
}

// === Model Export ===
export async function exportModel() {
  const modelId = Project!.model_identifier;
  const data = await Codecs.bedrock.compile();
  const filePath = pathJoin(
    pokebedrockResPath,
    "models/entity/pokemon",
    `${modelId}.geo.json`
  );

  writeFileSafe(filePath, data);
  log("exportModel", `Model exported to ${filePath}`);
}
