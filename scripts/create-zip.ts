import fs from "node:fs/promises";
import { createWriteStream, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ZipFile } from "yazl";
import { loadProjectConfig } from "../src/utils/project-config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const TMP_DIR = path.join(ROOT_DIR, "tmp");

const EXTERNAL_FILES = [
  "LICENSE",
  "PRIVACY.md",
  "NOTICE.md"
] as const;

type BrowserType = "chrome" | "firefox";
type ProjectConfig = {
  name: string;
  version: string;
};

async function getProjectConfig(): Promise<ProjectConfig> {
  const config = await loadProjectConfig()
  return {
    name: config.Project.name,
    version: config.Project.version
  } satisfies ProjectConfig;
}

function relpath(p: string): string {
  return path.relative(ROOT_DIR, p);
}

async function addDirectory(
  zip: ZipFile,
  directory: string,
  baseDirectory: string,
): Promise<void> {
  const entries = await fs.readdir(directory);

  for (const entry of entries) {
    const filePath = path.join(directory, entry);
    const archivePath = path.relative(baseDirectory, filePath);

    const info = await fs.stat(filePath);

    if (info.isDirectory()) {
      await addDirectory(zip, filePath, baseDirectory);
    } else {
      console.info(`[create-zip] :: Adding '${relpath(filePath)}' to zip file...`);
      zip.addFile(filePath, archivePath);
    }
  }
}

async function createArchive(
  sourceDir: string,
  outputPath: string,
  baseDirectory: string,
): Promise<void> {
  const zip = new ZipFile();
  const output = createWriteStream(outputPath);

  zip.outputStream.pipe(output);

  await addDirectory(zip, sourceDir, baseDirectory);

  zip.end();

  await new Promise<void>((resolve, reject) => {
    output.on("close", resolve);
    output.on("error", reject);
  });
}

async function createProductionZip(): Promise<void> {
  try {
    console.info("[create-zip] :: Starting production zip creation...");

    // CLI flags
    const args = process.argv.slice(2);
    const FLAT = args.some((x) => x === "--flat");
    const projectConfig = await getProjectConfig();

    // Parse --browser argument
    const browserArgIndex = args.findIndex(a => ['-b', '--browser'].includes(a));
    let browser: BrowserType | null = null; // default

    if (browserArgIndex !== -1) {
      const value = args[browserArgIndex + 1];
      if (!value || value.startsWith('-')) {
        throw new TypeError('Argument -b/--browser requires a value [chrome | firefox]');
      }
      if (!['chrome', 'firefox'].includes(value)) {
        throw new TypeError(`Invalid value for -b/--browser: "${value}". Expected [chrome | firefox]`);
      }
      browser = value as BrowserType;
    }

    // For Firefox, default to flat mode; for Chrome, default to non-flat
    const effectiveFlat = FLAT || browser === "firefox";

    if (effectiveFlat && !FLAT) {
      console.info(`[create-zip] :: Auto-enabled flat mode for ${browser}`);
    }

    console.info(`[create-zip] :: Target browser: ${browser}`);
    console.info(`[create-zip] :: Flat mode: ${effectiveFlat ? "yes (Firefox)" : "no (Chrome)"}`);

    // Get version from package.json
    const version = projectConfig.version;
    console.info(`[create-zip] :: Version: ${version}`);

    // Source directory is browser-specific
    const sourceDir = path.join(DIST_DIR, browser ?? '.');

    // Verify source directory exists
    try {
      await fs.access(sourceDir);
    } catch {
      throw new Error(`Source directory not found: ${sourceDir}. Run 'npm run build' first.`);
    }

    // Create archive directory name
    const archiveName = `${projectConfig.name}-v${version}${browser ? `-${browser}` : ''}`;
    const archiveDir = path.join(TMP_DIR, archiveName);
    const distZipPath = path.join(DIST_DIR, `${archiveName}.zip`);

    if (!existsSync(TMP_DIR)) {
      await fs.mkdir(TMP_DIR, { recursive: true });
      console.info(`[create-zip] :: Created temporary directory: ${relpath(TMP_DIR)}`);
    }

    // Create archive directory
    await fs.mkdir(archiveDir, { recursive: true });
    console.info(`[create-zip] :: Created archive directory: ${relpath(archiveDir)}`);

    const includedFiles: { source: string; dest: string }[] = [];

    // Include files from browser-specific dist/
    const distFiles = await fs.readdir(sourceDir);

    for (const file of distFiles) {
      includedFiles.push({
        source: path.join(sourceDir, file),
        dest: path.join(archiveDir, file),
      });
    }

    // Include external files
    for (const file of new Set(EXTERNAL_FILES)) {
      const source = path.resolve(file);

      includedFiles.push({
        source,
        dest: path.join(
          archiveDir,
          path.relative(ROOT_DIR, source),
        ),
      });
    }

    for (const fileDict of includedFiles) {
      const sourcePath = fileDict["source"];
      const destPath = fileDict["dest"];

      const stats = await fs.stat(sourcePath);
      if (stats.isDirectory()) {
        await fs.cp(sourcePath, destPath, { recursive: true });
      } else {
        await fs.copyFile(sourcePath, destPath);
      }

      console.info(`[create-zip] :: Copied: '${path.relative(ROOT_DIR, sourcePath)}'`);
    }

    // Create zip archive
    console.info(`[create-zip] :: Creating zip archive: ${relpath(distZipPath)}`);
    console.info("[create-zip] :: Zipping ---------------------- BEGIN");
    const baseDir = effectiveFlat ? archiveDir : path.dirname(archiveDir);
    await createArchive(archiveDir, distZipPath, baseDir);
    console.info("[create-zip] :: Zipping ---------------------- DONE");

    // Clean up temporary directory
    await fs.rm(archiveDir, { recursive: true, force: true });
    console.info(`[create-zip] :: Cleaned up temporary directory: ${relpath(archiveDir)}`);

    console.info("[create-zip] :: Production zip creation completed successfully!");
  } catch (error) {
    console.error("[create-zip] :: Error creating production zip:", error);
    // Attempt cleanup even on error
    try {
      await fs.rm(TMP_DIR, { recursive: true, force: true });
    } catch (cleanupError) {
      console.error("[create-zip] :: Error during cleanup:", cleanupError);
    }
    process.exit(1);
  }
}

// Execute the function
createProductionZip();
