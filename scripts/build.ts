import fs from "node:fs/promises";
import path from "node:path";
import { build as esbuild, type BuildOptions } from "esbuild";
import { generateManifest } from "./build-manifest.js";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const SRC_DIR = path.join(ROOT_DIR, "src");

const args = process.argv.slice(2);
const IS_ALL = args.includes("--all");
const IS_PROD = args.some(x => ["--prod", "--production"].includes(x));

const EXTERNAL_FILES = [
  ["assets", path.join(ROOT_DIR, "assets")],
  [".", PUBLIC_DIR],
] as const;

console.info(`[#] Build Mode: ${IS_PROD ? "production" : "development"}${IS_ALL ? " (all browsers)" : ""}\n`);

/** Build options for ESBuild */
const buildOptions: BuildOptions = {
  platform: "browser",
  charset: "utf8",
  bundle: true,

  // format: "...",  // <-- this one is explicitly defined below, see `entries`
  target: "chrome120",

  sourcemap: !IS_PROD,  // Set to false for production
  minify: IS_PROD,      // Set to true for production

  legalComments: "inline",
  logLevel: "info",
};

function src(...paths: string[]): string {
  return path.join(SRC_DIR, ...paths);
}


const entries = {
  background: {
    entryPoints: [src("background", "index.ts")],
    format: "esm" as const,
  },

  "quest-home": {
    entryPoints: [src("content", "quest-home.ts")],
    format: "iife" as const,
  },

  "quest-code": {
    entryPoints: [src("content", "quest-code.ts")],
    format: "iife" as const,
  },

  "user-agent-override": {
    entryPoints: [src("userscript", "user-agent-override.ts")],
    format: "iife" as const,
  },
};


async function prebuild(): Promise<void> {
  if (IS_ALL) {
    await fs.rm(path.join(DIST_DIR, "chrome"), { recursive: true, force: true });
    await fs.rm(path.join(DIST_DIR, "firefox"), { recursive: true, force: true });
    await fs.mkdir(path.join(DIST_DIR, "chrome"), { recursive: true });
    await fs.mkdir(path.join(DIST_DIR, "firefox"), { recursive: true });
    console.info("[esbuild:prebuild] :: Created dist/chrome/ and dist/firefox/");
  } else {
    await fs.rm(DIST_DIR, { recursive: true, force: true });
    console.info(
      "[esbuild:prebuild] :: Removed recursively directory",
      `'${path.relative(ROOT_DIR, DIST_DIR)}/'`
    );

    await fs.mkdir(DIST_DIR, { recursive: true });
    console.info(
      "[esbuild:prebuild] :: Created directory",
      `'${path.relative(ROOT_DIR, DIST_DIR)}/'`
    );
  }
}

async function postbuild(targetDir: string): Promise<void> {
  for (const [base, source] of EXTERNAL_FILES) {
    // Skip public/ (contains manifest) - handled separately
    if (base === ".") continue;

    const outbase = path.join(targetDir, base);
    await fs.cp(source, outbase, {
      recursive: true,
      preserveTimestamps: true,
    });

    console.info(`[esbuild:postbuild] :: Copied '${path.relative(ROOT_DIR, source)}' to '${path.relative(ROOT_DIR, outbase)}' directory recursively`);
  }
}

async function build(): Promise<void> {
  // -- Pre-build
  await prebuild();
  console.info("[esbuild:prebuild] :: Pre-build completed!");

  console.info("[esbuild:build] :: Building the application...");

  // Build JS files ONCE to a temp location, then copy
  const tempDir = path.join(ROOT_DIR, ".dist-temp");
  await fs.rm(tempDir, { recursive: true, force: true });
  await fs.mkdir(tempDir, { recursive: true });

  try {
    for (const [name, options] of Object.entries(entries)) {
      const outfile = path.join(tempDir, `${name}.js`);

      await esbuild({
        ...buildOptions,
        ...options,

        outfile,
      });
    }

    if (IS_ALL) {
      // Copy to both browser dirs
      for (const browser of ["chrome", "firefox"] as const) {
        const browserDir = path.join(DIST_DIR, browser);

        // Copy JS files
        for (const [name] of Object.entries(entries)) {
          await fs.cp(
            path.join(tempDir, `${name}.js`),
            path.join(browserDir, `${name}.js`)
          );
          // Copy sourcemap if exists (dev mode)
          if (!IS_PROD) {
            const mapSrc = path.join(tempDir, `${name}.js.map`);
            const mapDest = path.join(browserDir, `${name}.js.map`);
            try { await fs.cp(mapSrc, mapDest); } catch { /* ignore */ }
          }
        }

        // Copy assets (skip public/ - contains manifest)
        await postbuild(browserDir);

        // Generate manifest for this browser
        await generateManifest({
          use: browser,
          minify: IS_PROD,
          outputDir: browserDir,
        });
      }

      // Cleanup temp
      await fs.rm(tempDir, { recursive: true, force: true });
    } else {
      // SINGLE BROWSER (current behavior) - default to Chrome
      for (const [name, options] of Object.entries(entries)) {
        const outfile = path.join(DIST_DIR, `${name}.js`);
        await esbuild({
          ...buildOptions,
          ...options,
          outfile,
        });
      }
      await postbuild(DIST_DIR);
      // Generate default Chrome manifest
      await generateManifest({
        use: "chrome",
        minify: IS_PROD,
        outputDir: DIST_DIR,
      });
    }

    console.info("[esbuild:build] :: Build completed!");
  } catch (error) {
    // Cleanup temp on error
    try { await fs.rm(tempDir, { recursive: true, force: true }); } catch { /* ignore */ }
    throw error;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

await build();
console.info("[esbuild] :: Build completed!");
