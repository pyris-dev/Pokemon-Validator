import * as esbuild from "esbuild";
import * as fsExtra from "fs-extra";
import * as config from "./package.json";

const isWatchMode =
  process.argv.includes("--watch") || process.argv.includes("-w");

const dir = "./dist";

if (!fsExtra.existsSync(dir)) {
  fsExtra.mkdirSync(dir);
}
fsExtra.emptyDirSync(dir);

const notificationPlugin: esbuild.Plugin = {
  name: "notification-plugin",
  setup(build) {
    let buildStart = new Date();

    build.onStart(() => {
      buildStart = new Date();
      console.log(
        `\x1b[33m%s\x1b[0m`,
        `[${new Date().toLocaleTimeString()}]`,
        `🔄 Build started...`
      );
    });

    build.onEnd((result) => {
      const duration = new Date().getTime() - buildStart.getTime();
      if (result.errors.length > 0) {
        console.error(
          `\x1b[31m%s\x1b[0m`,
          `[${new Date().toLocaleTimeString()}]`,
          `❌ Build failed with ${result.errors.length} error(s) in ${duration}ms`
        );
      } else {
        console.log(
          `\x1b[32m%s\x1b[0m`,
          `[${new Date().toLocaleTimeString()}]`,
          `✅ Build completed successfully in ${duration}ms for development`
        );
      }
    });
  },
};

esbuild
  .context({
    entryPoints: ["src/index.ts"],
    outfile: `dist/${config.name}.js`,
    bundle: true,
    minify: false,
    format: "esm",
    sourcemap: true,
    plugins: [notificationPlugin],
    mainFields: ["main"],
    platform: "node",
  })
  .then(async (ctx) => {
    if (isWatchMode) {
      await ctx.watch();
      console.log("\x1b[36m%s\x1b[0m", "👀 Watching for changes...");
    }
    if (!isWatchMode) {
      await ctx.rebuild();
      await ctx.dispose();
    }
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
