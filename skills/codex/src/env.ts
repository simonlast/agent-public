import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

export const repoRoot = resolve(process.cwd(), "../..");
export const envrcPath = resolve(repoRoot, ".envrc");

export const upsertEnvExport = async (key: string, value: string): Promise<void> => {
  let current = "";
  try {
    current = await readFile(envrcPath, "utf8");
  } catch {
    current = "";
  }

  const line = `export ${key}="${value.replaceAll('"', '\\"')}"`;
  const pattern = new RegExp(`^export ${key}=.*$`, "m");
  const next = pattern.test(current)
    ? current.replace(pattern, line)
    : `${current}${current.endsWith("\n") || current.length === 0 ? "" : "\n"}${line}\n`;

  await writeFile(envrcPath, next, "utf8");
};
