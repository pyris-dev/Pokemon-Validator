import { ToastColors } from "./const";
import {
  buildModelIdentifier,
  checkAnimationNames,
  checkTextureNames,
  hasValidIdentifierShape,
  normalizeIdentifier,
  parseModelIdentifier,
  stripImageExtension,
  suggestIdentifiers,
  type NamingReport
} from "./naming";
import { getValidPokemonIdentifiers } from "./pack";
import { showToast } from "./util";

interface ValidationStep {
  name: string;
  validate: () => ValidationStepResult | Promise<ValidationStepResult>;
  autoFix?: () => ValidationStepResult | Promise<ValidationStepResult>;
}

interface ValidationStepResult {
  valid: boolean;
  message?: string;
  /** Non-blocking notes, shown after the step passes. */
  warnings?: string[];
  /** False when the step's auto-fix cannot do anything about the failure. */
  fixable?: boolean;
}

const bullets = (lines: string[]) => lines.map((l) => ` ● ${l}`).join("<br>");

function reportToResult(report: NamingReport): ValidationStepResult {
  return {
    valid: report.errors.length === 0,
    message: bullets(report.errors),
    warnings: report.warnings,
    fixable: report.renames.size > 0
  };
}

export class ProjectValidator {
  /**
   * List of validation steps to be executed for the project.
   */
  static validationSteps: ValidationStep[] = [
    {
      name: "Project",
      validate: () => this.checkIfProject()
    },
    {
      name: "Model Format",
      validate: () => this.checkModelFormat()
    },
    {
      name: "Model Identifier",
      validate: () => this.checkIfModelIdentifierExists()
    },
    {
      name: "Pokémon Identifier",
      validate: () => this.validateModelIdentifier(),
      autoFix: () => this.autoFixModelIdentifier()
    },
    {
      name: "Geometry",
      validate: () => this.validateGeometry()
    },
    {
      name: "Textures",
      validate: () => this.validateTextures(),
      autoFix: () => this.autoFixTextures()
    },
    {
      name: "Animations",
      validate: () => this.validateAnimations(),
      autoFix: () => this.autoFixAnimations()
    }
  ];

  /**
   * Validates the current project using all available checks.
   * @returns {Promise<boolean>} True if the project is valid, false otherwise.
   */
  static async validate(): Promise<boolean> {
    const total = this.validationSteps.length;

    for (let index = 0; index < total; index++) {
      const step = this.validationSteps[index];
      const result = await step.validate();
      if (!result.valid) {
        const fixed = await this.showFailureDialog(step, result, index, total);
        if (!fixed) return false;
        continue;
      }

      this.showPassed(step, index, total, result);
    }

    showToast(
      "All checks passed! This Pokémon model is valid.",
      ToastColors.Success
    );
    return true;
  }

  private static showPassed(
    step: ValidationStep,
    index: number,
    total: number,
    result: ValidationStepResult
  ) {
    showToast(
      `Validation Step ${index + 1}/${total} (${step.name}): Passed`,
      ToastColors.Success
    );
    if (result.warnings && result.warnings.length > 0)
      showToast(
        `${step.name} warnings:\n${result.warnings.join("\n")}`,
        ToastColors.Warning
      );
  }

  private static async showFailureDialog(
    step: ValidationStep,
    result: ValidationStepResult,
    index: number,
    total: number
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const offerAutoFix = Boolean(step.autoFix) && result.fixable !== false;
      console.log(result.message);
      new Dialog(`validation-failed-${index}`, {
        title: `Validation Step ${index + 1}/${total} Failed`,
        lines: [
          `<b>${step.name}</b>`,
          "<br>",
          `<p>${result.message ?? "Validation failed."}</p>`,
          ...(result.warnings?.length
            ? ["<br>", `<p>Warnings:<br>${bullets(result.warnings)}</p>`]
            : [])
        ],
        buttons: offerAutoFix ? ["Auto-Fix", "Cancel"] : ["Close"],
        async onConfirm() {
          if (!offerAutoFix || !step.autoFix) {
            resolve(false);
            return;
          }

          const fixResult = await step.autoFix();
          const rerunResult = await step.validate();
          if (!rerunResult.valid) {
            resolve(
              await ProjectValidator.showFailureDialog(
                step,
                rerunResult,
                index,
                total
              )
            );
            return;
          }

          ProjectValidator.showPassed(step, index, total, rerunResult);
          if (fixResult.message)
            showToast(fixResult.message, ToastColors.Warning);
          resolve(true);
        },
        onCancel() {
          resolve(false);
        }
      }).show();
    });
  }

  // ----------------------------------
  //  Validation logic functions below
  // ----------------------------------

  static async validateModelIdentifier(): Promise<ValidationStepResult> {
    const identifier = Project!.model_identifier;
    const species = Array.from(await getValidPokemonIdentifiers());
    if (species.length === 0)
      return {
        valid: false,
        fixable: false,
        message:
          "Could not load the Pokémon list from the resource pack or pokemon.json."
      };

    const problems: string[] = [];
    const parsed = parseModelIdentifier(identifier);
    if (!hasValidIdentifierShape(identifier))
      problems.push(
        `"${identifier}" must be lowercase and look like "[male_|female_]<pokemon>[_<skin>]".`
      );
    if (!species.includes(parsed.species)) {
      const similar = suggestIdentifiers(
        normalizeIdentifier(identifier),
        species
      );
      problems.push(
        `"${parsed.species}" is not a valid Pokémon identifier.` +
          (similar.length > 0
            ? ` Did you mean: ${similar.map((s) => `"${s}"`).join(", ")}?`
            : "")
      );
    }
    return { valid: problems.length === 0, message: bullets(problems) };
  }

  static async autoFixModelIdentifier(): Promise<ValidationStepResult> {
    const species = Array.from(await getValidPokemonIdentifiers());
    const normalized = normalizeIdentifier(Project!.model_identifier);
    const parsed = parseModelIdentifier(normalized);

    const apply = (identifier: string): ValidationStepResult => {
      Project!.model_identifier = identifier;
      return {
        valid: true,
        message: `Model identifier automatically fixed to "${identifier}".`
      };
    };

    if (species.includes(parsed.species)) {
      // A skin can't contain underscores, so "halloween_2" becomes "halloween2".
      return apply(
        buildModelIdentifier({
          ...parsed,
          skin: parsed.skin?.replace(/_/g, "")
        })
      );
    }

    const similar = suggestIdentifiers(normalized, species).filter(
      hasValidIdentifierShape
    );
    if (similar.length === 0)
      return { valid: false, message: "No similar Pokémon identifiers found." };

    return new Promise((resolve) => {
      const selectionDialog = new Dialog({
        title: "Select a Similar Pokémon Identifier",
        lines: [
          "Please select a similar Pokémon identifier from the list below."
        ],
        buttons: ["Confirm", "Cancel"],
        form: {
          similarSelection: {
            type: "inline_select",
            default: similar[0],
            label: "Similar Pokémon Identifier",
            options: Object.fromEntries(similar.map((s) => [s, s]))
          }
        },
        onConfirm() {
          const formResult = selectionDialog.getFormResult();
          resolve(apply(formResult.similarSelection.toString()));
        },
        onCancel() {
          resolve({ valid: false, message: "User cancelled the auto-fix." });
        }
      }).show();
    });
  }

  static checkIfProject(): ValidationStepResult {
    return Project
      ? { valid: true }
      : { valid: false, message: "No project open." };
  }

  static checkModelFormat(): ValidationStepResult {
    return Format.id === "bedrock"
      ? { valid: true }
      : {
          valid: false,
          message: `This can only be run on a Bedrock model, not "${Format.id}".`
        };
  }

  static checkIfModelIdentifierExists(): ValidationStepResult {
    const identifier = Project!.model_identifier;
    return identifier && identifier.length > 0
      ? { valid: true }
      : { valid: false, message: "No model identifier found." };
  }

  static async validateGeometry(): Promise<ValidationStepResult> {
    const identifier = Project!.model_identifier;
    let geometry: any;
    try {
      const compiled: unknown = await Codecs.bedrock.compile();
      geometry = typeof compiled === "string" ? JSON.parse(compiled) : compiled;
    } catch (err) {
      return {
        valid: false,
        fixable: false,
        message: `The model could not be compiled: ${err}`
      };
    }

    const warnings: string[] = [];
    const geometries: any[] = geometry["minecraft:geometry"] ?? [];
    if (
      !geometries.some(
        (g) => g.description?.identifier === `geometry.${identifier}`
      )
    )
      warnings.push(
        `The exported geometry will not be named "geometry.${identifier}".`
      );

    return { valid: true, warnings };
  }

  static validateTextures(): ValidationStepResult {
    const model = parseModelIdentifier(Project!.model_identifier);
    const names = Project!.textures.map((t) => stripImageExtension(t.name));
    return reportToResult(checkTextureNames(names, model));
  }

  static autoFixTextures(): ValidationStepResult {
    const model = parseModelIdentifier(Project!.model_identifier);
    const textures = Project!.textures;
    const { renames } = checkTextureNames(
      textures.map((t) => stripImageExtension(t.name)),
      model
    );

    const targets = textures.filter((t) =>
      renames.has(stripImageExtension(t.name))
    );
    Undo.initEdit({ textures: targets } as UndoAspects);
    for (const texture of targets)
      texture.name = `${renames.get(stripImageExtension(texture.name))}.png`;
    Undo.finishEdit("Rename textures");
    return {
      valid: true,
      message: `Renamed ${targets.length} texture(s) to match the naming scheme.`
    };
  }

  static validateAnimations(): ValidationStepResult {
    const model = parseModelIdentifier(Project!.model_identifier);
    const names = Project!.animations.map((a) => a.name);
    return reportToResult(checkAnimationNames(names, model));
  }

  static autoFixAnimations(): ValidationStepResult {
    const model = parseModelIdentifier(Project!.model_identifier);
    const animations = Project!.animations;
    const { renames } = checkAnimationNames(
      animations.map((a) => a.name),
      model
    );

    const targets = animations.filter((a) => renames.has(a.name));
    Undo.initEdit({ animations: targets } as UndoAspects);
    for (const animation of targets)
      animation.name = renames.get(animation.name)!;
    Undo.finishEdit("Rename animations");
    return {
      valid: true,
      message: `Renamed ${targets.length} animation(s) to match the naming scheme.`
    };
  }
}
