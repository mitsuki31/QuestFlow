// This constant stores the manifest in this runtime into memory
const EXT_MANIFEST = (() => {
  // Create an immediate function here to get the runtime manifest
  try {
    return chrome.runtime.getManifest() ?? null;
  } catch {
    return null;
  }
})();

/**
 * Gets the full extension manifest.
 * @returns Manifest object, or `null` if unavailable (e.g., outside extension context).
 */
export function getManifest(): chrome.runtime.Manifest | null {
  return EXT_MANIFEST;
}

/**
 * Gets the extension name from the manifest.
 * @returns Extension name string, or `null` if unavailable.
 */
export function getName(): string | null {
  return EXT_MANIFEST?.name ?? null;
}


type ManifestVersionI = {
  major: number;
  minor: number;
  patch: number;
  beta?: number | undefined;
};

/**
 * Gets the current extension version from the manifest.
 *
 * @param asObject - Whether to return as parts in an object.
 *
 * @returns Extension version string or an object contains version parts,
 *          or `null` if unavailable (e.g., outside extension context).
 */
export function getVersion(): string | null;
export function getVersion(asObject?: boolean): string | ManifestVersionI | null;
export function getVersion(asObject: false): string | null;
export function getVersion(asObject: true): ManifestVersionI | null;

export function getVersion(asObject = false): string | ManifestVersionI | null {
  const version = EXT_MANIFEST?.version ?? null;

  if (version === null) return null;
  if (!asObject) return version ?? null;

  const [major, minor, patch, beta] = version.split('.').map(n => parseInt(n, 10));

  return {
    major: major!,
    minor: minor!,
    patch: patch!,
    beta: beta ?? undefined
  } satisfies ManifestVersionI;
}
