"use strict";
let button;
Plugin.register("pokemon_validator", {
    title: "Pokemon Validator",
    author: "Nathan93705",
    description: "Test",
    icon: "bar_chart",
    version: "0.0.1",
    variant: "both",
    onload: () => {
        button = new Action("validate", {
            name: "Validate Pokemon",
            description: "Validates The Current Model Is A Good Pokemon",
            icon: "bar_chart",
            click: () => {
                if (Format.id != "bedrock")
                    return Blockbench.showToastNotification({
                        text: `This cant only be ran on a bedrock entity ${Format.id}`,
                        color: "#cc0202",
                    });
                const typeId = Project.bedrock_meta?.identifier;
                if (!typeId)
                    return Blockbench.showToastNotification({
                        text: `No Model Identifier Found`,
                        color: "#cc0202",
                    });
                Blockbench.showStatusMessage(`This is a Bedrock Entity: ${typeId}`);
            },
        });
        MenuBar.addAction(button, "filter");
    },
    onunload() {
        button.delete();
    },
});
