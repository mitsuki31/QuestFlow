/// <reference types="./project-config.d.ts" />

import path from 'node:path';
import { readFile } from "node:fs/promises";
import { parse } from "ini";

type ConfigSection = Record<string, unknown>;

const CONFIG_KEYS = {
  Project: ["name", "version", "url", "description"],
  Author: ["name", "github"],
  License: ["identifier", "file"],
  Repository: ["owner", "name", "defaultBranch"]
} as const satisfies Record<keyof ProjectConfig, readonly string[]>;

function isRecord(value: unknown): value is ConfigSection {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getRequiredString(
  section: ConfigSection,
  key: string,
): string {
  const value = section[key];

  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing or invalid configuration for ${key}.`);
  }

  return value.trim();
}

function parseSection<T extends string>(
  section: ConfigSection,
  keys: readonly T[],
): Record<T, string> {
  if (!isRecord(section)) throw new Error("Invalid section object");

  return keys.reduce((acc, key) => {
    const newKey = key[0]?.toUpperCase() + key.slice(1);
    acc[key] = getRequiredString(section, newKey);
    return acc;
  }, {} as Record<T, string>);
}

export function parseProjectConfig(source: string, filePath = "PROJECT.ini"): ProjectConfig {
  const parsed: unknown = parse(source);

  if (!isRecord(parsed)) {
    throw new Error(`Invalid project config: ${path.resolve(filePath)}`);
  }

  const projectSection = parseSection(parsed.Project as ConfigSection, CONFIG_KEYS.Project) as ProjectSection;
  const authorSection = parseSection(parsed.Author as ConfigSection, CONFIG_KEYS.Author) as AuthorSection;
  const licenseSection = parseSection(parsed.License as ConfigSection, CONFIG_KEYS.License) as LicenseSection;
  const repositorySection = parseSection(parsed.Repository as ConfigSection, CONFIG_KEYS.Repository) as RepositorySection;

  const config: ProjectConfig = {
    Project: projectSection,
    Author: authorSection,
    License: licenseSection,
    Repository: repositorySection,
  };

  let projectUrl: URL;

  try {
    projectUrl = new URL(config.Project.url);
  } catch {
    throw new URIError("[Project] Url must be a valid URL.");
  }

  if (projectUrl.protocol !== "https:") {
    throw new URIError(`[Project] Url must use HTTPS => ${projectUrl}`);
  }

  return config;
}

export async function loadProjectConfig(
  filePath = "PROJECT.ini",
): Promise<ProjectConfig> {
  const source = await readFile(filePath, "utf8");

  return parseProjectConfig(source, filePath);
}
