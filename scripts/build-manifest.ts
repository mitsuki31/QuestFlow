import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProjectConfig } from '../src/utils/project-config';

type ManifestType = "chrome" | "firefox";
type ManifestPlaceholders = {
  name: string;
  version: `${number}.${number}.${number}`;
  description: string;
  homepage_url: string;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname, "..");
const MANIFEST_FILE = path.join(ROOT_DIR, 'public', 'manifest.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PROJECT_INI_FILE = path.join(ROOT_DIR, 'PROJECT.ini');
const PROJECT_CFG = await loadProjectConfig(PROJECT_INI_FILE);

// Field names in this list will always be dropped
const RM_DEFAULT = [
  "$schema"
] as const;

const RM_CHROME_FIELDS = [
  "background.scripts",
  "browser_specific_settings"
] as const;

const RM_FIREFOX_FIELDS = [
  "background.service_worker"
] as const;


// CLI Arguments
type ParsedArgs = {
  use: ManifestType | undefined;
  minify: boolean;
  outputDir: string;
};

function parseArgs(args: NodeJS.Process["argv"]): ParsedArgs {
  const useArgIndex = args.findIndex(a => ['-u', '--use'].includes(a));
  let use: ManifestType | null = null;

  if (useArgIndex !== -1) {
    const value = args[useArgIndex + 1];

    if (!value || value.startsWith('-')) {
      throw new TypeError('Argument -u/--use requires a value [chrome | firefox]');
    }

    if (!['chrome', 'firefox'].includes(value)) {
      throw new TypeError(`Invalid value for -u/--use: "${value}". Expected [chrome | firefox]`);
    }

    use = value as ManifestType;
  }

  // Parse -o/--output
  const outputArgIndex = args.findIndex(a => ['-o', '--output'].includes(a));
  let outputDir = DIST_DIR;

  if (outputArgIndex !== -1) {
    const value = args[outputArgIndex + 1];
    if (!value || value.startsWith('-')) {
      throw new TypeError('Argument -o/--output requires a directory path');
    }
    outputDir = path.resolve(ROOT_DIR, value);
  }

  return {
    use: use || undefined,
    minify: args.some(v => ['-m', '--minify'].includes(v)),
    outputDir,
  } satisfies ParsedArgs
}


// Manifest Placeholders
const PLACHOLDER_REGEX = /\{([A-Za-z_0-9]+)\}/;
const PLACHOLDER_REGEX_G = new RegExp(PLACHOLDER_REGEX.source, 'g');

const MANIFEST_PLACEHOLDERS: Readonly<ManifestPlaceholders> = {
  name: PROJECT_CFG.Project.name,
  version: PROJECT_CFG.Project.version as ManifestPlaceholders["version"],
  description: PROJECT_CFG.Project.description,
  homepage_url: PROJECT_CFG.Project.url
};


// Exported interface for programmatic use
export interface ManifestOptions {
  use: ManifestType;
  minify: boolean;
  outputDir: string;
  manifestPath?: string;
  projectConfig?: typeof PROJECT_CFG;
}

// Exported function for programmatic use
export async function generateManifest(opts: ManifestOptions): Promise<string> {
  const manifest = loadJson<Record<string, any>>(opts.manifestPath || MANIFEST_FILE);

  const selectedRmFields = [
    ...RM_DEFAULT,
    ...(opts.use === 'firefox' ? RM_FIREFOX_FIELDS : RM_CHROME_FIELDS)
  ];

  let newManifest = structuredClone(manifest) as typeof manifest;
  for (const field of selectedRmFields) {
    newManifest = removeField(newManifest, field);
  }

  newManifest = parseManifest(newManifest);

  await fs.promises.mkdir(opts.outputDir, { recursive: true });
  const outputManifestPath = path.join(opts.outputDir, 'manifest.json');
  await fs.promises.writeFile(
    outputManifestPath,
    JSON.stringify(newManifest, null, opts.minify ? 0 : 2),
    'utf8'
  );

  console.log(`Wrote ${path.relative(ROOT_DIR, outputManifestPath)}`);
  return outputManifestPath;
}

function stripJsonComments(content: string): string {
  let result = '';
  let inString = false;
  let escaped = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const next = content[i + 1];

    if (inLineComment) {
      if (char === '\n' || char === '\r') {
        inLineComment = false;
        result += char;
      }
      continue;
    }

    if (inBlockComment) {
      if (char === '*' && next === '/') {
        inBlockComment = false;
        i++;
      } else if (char === '\n' || char === '\r') {
        result += char;
      }
      continue;
    }

    if (inString) {
      result += char;

      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }

      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
      continue;
    }

    if (char === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }

    if (char === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }

    result += char;
  }

  return result;
}

function loadJson<T = unknown>(
  filePath: string
): T {
  const absolutePath = path.resolve(filePath);
  const content = fs.readFileSync(absolutePath, 'utf8');

  const cleaned = stripJsonComments(content);

  return JSON.parse(cleaned) as T;
}

// Builds strict-JSON DNR rules from a JSONC source, syncing the User-Agent
// header value to the given string (single source: ELECTRON_USER_AGENT).
export function buildRulesJson(source: string, userAgent: string): string {
  const rules = JSON.parse(stripJsonComments(source)) as Array<Record<string, any>>;

  for (const rule of rules) {
    const headers = rule.action?.requestHeaders;
    if (!Array.isArray(headers)) continue;

    for (const header of headers) {
      if (header?.header === "User-Agent") {
        header.value = userAgent;
      }
    }
  }

  return `${JSON.stringify(rules, null, 2)}\n`;
}


function removeField<T extends Record<string, unknown>>(
  obj: T,
  fieldPath: string
): T {
  if (!obj || !fieldPath) return obj;

  const keys = fieldPath.split('.');
  const targetKey = keys.pop()!;

  let current: any = obj;
  let currentPath = '';

  for (const key of keys) {
    if (
      current === null ||
      typeof current !== 'object' ||
      !(key in current)
    ) {
      return obj;
    }

    current = current[key];
    currentPath += '.' + key;
  }

  if (current !== null && typeof current === 'object') {
    if (Array.isArray(current)) {
      const index = Number(targetKey);

      if (
        Number.isInteger(index) &&
        index >= 0 &&
        index < current.length &&
        String(index) === targetKey
      ) {
        const droppedTarget = current.splice(index, 1);
        console.log(`Dropped an element: ${JSON.stringify(droppedTarget)} (from '${currentPath}')`);
      }
    } else {
      delete current[targetKey];
      console.log(`Removed key: ${JSON.stringify(`${currentPath}.${targetKey}`)}`);
    }
  }

  return obj;
}

function parseManifest<T extends Record<string, unknown>>(obj: T): T {
  const newObj = structuredClone(obj) as Record<string, unknown>;

  for (const [key, value] of Object.entries(newObj)) {
    if (typeof value === 'string') {
      if (!PLACHOLDER_REGEX_G.test(value)) continue;

      newObj[key] = value.replace(
        PLACHOLDER_REGEX_G,
        (match, key) => (
          MANIFEST_PLACEHOLDERS[key as keyof ManifestPlaceholders]
            ?? match
        )
      ) as T[Extract<keyof T, string>];
    } else if (Array.isArray(value)) {
      newObj[key] = value.map((item) => (
        typeof item === 'object' && item !== null
          ? parseManifest(item as Record<string, unknown>)
          : typeof item === 'string'
            ? parseManifest({ value: item }).value
            : item
        )
      ) as T[Extract<keyof T, string>];
    } else if (typeof value === 'object' && value !== null) {
      newObj[key] = parseManifest(
        value as Record<string, unknown>
      ) as T[Extract<keyof T, string>];
    }
  }

  return newObj as T;
}



// CLI entry point
function build() {
  const args = process.argv.slice(2);
  const parsedArgs = parseArgs(args);

  if (!parsedArgs.use) {
    throw new TypeError('Missing required -u/--use argument [chrome | firefox]');
  }

  generateManifest({
    use: parsedArgs.use,
    minify: parsedArgs.minify,
    outputDir: parsedArgs.outputDir,
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}

if (import.meta.main) {
  build();
}