import * as config from "../package.json";
import { pluginIcon } from "./icons/plugin";
import { buttonIcon } from "./icons/button";
import { validateProject } from "./validator";
import { exportProject } from "./export";

let validateButton: Action;
let exportButton: Action;

// Register the plugin using metadata from package.json
// @ts-ignore: Blockbench Plugin API global
Plugin.register(config.name, {
  title: "Pokebedrock: Pokémon Validator",
  author: "Nathan93705",
  description: config.description,
  icon: pluginIcon,
  version: config.version,
  variant: "both",

  // Called when plugin is loaded
  onload() {
    // Define the validate button
    validateButton = new Action("validate-project", {
      name: "Validate Pokémon",
      description: "Checks if the current model is a valid Pokémon",
      icon: buttonIcon,
      click: validateProject,
    });

    // Define the export button
    exportButton = new Action("export-project", {
      name: "Export Pokémon",
      description: "Exports the current model to the Pokémon resource pack",
      icon: buttonIcon,
      click: exportProject,
    });

    // Add buttons to the "filter" menu category
    MenuBar.addAction(validateButton, "filter");
    MenuBar.addAction(exportButton, "filter");
  },

  // Cleanup on unload
  onunload() {
    validateButton.delete();
    exportButton.delete();
  },
});
