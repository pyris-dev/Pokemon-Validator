import * as config from "../package.json";
import { pluginIcon } from "./icons/plugin";
import { buttonIcon } from "./icons/button";
import { exportProject } from "./export";
import { setFs, setProcess } from "./runtime";
import { ProjectValidator } from "./validator";

/**
 * Array to store the action buttons for the plugin
 */
const buttons: Action[] = [];

/**
 * Variables to store the file system and process modules for non-web platforms
 */

// Register the plugin using metadata from package.json
BBPlugin.register(config.name, {
  title: "Pokebedrock: Pokémon Validator",
  author: "Nathan93705",
  description: config.description,
  icon: pluginIcon,
  version: config.version,
  variant: "both",

  oninstall() {
    const message = ["Pokebedrock: Pokémon Validator installed successfully!"];
    if (Blockbench.platform == "web")
      message.push(
        "<br> Running on the web will have limited features compared to the desktop version."
      );
    new Dialog({
      title: "Pokebedrock: Pokémon Validator",
      lines: message,
      buttons: ["OK"]
    }).show();
  },

  // Called when plugin is loaded
  onload() {
    // Define the validate button
    buttons.push(
      new Action("validate-project", {
        name: "Validate Pokémon",
        description: "Checks if the current model is a valid Pokémon",
        icon: buttonIcon,
        click: () => ProjectValidator.validate()
      })
    );

    // Block for non-web platforms
    if (Blockbench.platform != "web") {
      // Prompts the user for permission to access the file system and process information
      setFs(require("fs", { optional: false }));
      setProcess(require("process", { optional: false }));

      // Define the export button
      buttons.push(
        new Action("export-project", {
          name: "Export Pokémon",
          description: "Exports the current model to the Pokémon resource pack",
          icon: buttonIcon,
          click: exportProject
        })
      );
    }

    // Add buttons to the "filter" menu category
    buttons.forEach((button) => MenuBar.addAction(button, "filter"));
  },
  // Cleanup on unload
  onunload() {
    buttons.forEach((button) => button.delete());
    buttons.length = 0;
  }
});
