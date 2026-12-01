import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const BACKEND_DIRECTORY = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Load backend/.env without requiring a third-party dotenv dependency.
try {
  const envText = readFileSync(resolve(BACKEND_DIRECTORY, ".env"), "utf8");
  for (const line of envText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex <= 0) continue;

    const key = trimmed.slice(0, equalsIndex).trim();
    let value = trimmed.slice(equalsIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
} catch {
  // A missing .env is acceptable; environment variables may be provided externally.
}

// The desktop tools depend on uvx/Ollama binaries that are often installed
// outside the inherited PATH, so make those locations discoverable.
const homeDirectory = os.homedir();
const extraPaths = [
  resolve(homeDirectory, ".local", "bin"),
  resolve(homeDirectory, "AppData", "Local", "Programs", "Ollama"),
];
const currentPath = process.env.PATH ?? "";
const pathEntries = currentPath.split(";").filter(Boolean);
const missingPaths = extraPaths.filter(
  (candidate) =>
    !pathEntries.some(
      (entry) => entry.toLowerCase() === candidate.toLowerCase(),
    ),
);
if (missingPaths.length > 0) {
  process.env.PATH = [...missingPaths, ...pathEntries].join(";");
}

export { BACKEND_DIRECTORY };
