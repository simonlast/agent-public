#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_MODEL = "gpt-image-1.5";
const DEFAULT_SIZE = "1024x1024";
const DEFAULT_QUALITY = "auto";
const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUTPUT_DIR = resolve(__dirname, "../downloads/generated-images");

const args = process.argv.slice(2);

const readArg = (name, fallback = undefined) => {
  const idx = args.indexOf(name);
  if (idx === -1) return fallback;
  return args[idx + 1];
};

const hasFlag = (name) => args.includes(name);

const usage = () => {
  console.log(
    [
      "Usage:",
      "  npm run imggen -- --prompt \"...\" [--out /path/file.png] [--model gpt-image-1.5] [--size 1024x1024] [--quality auto]",
      "",
      "Options:",
      "  --prompt   Required text prompt",
      "  --out      Output image path (default under skills/image-generation/downloads/generated-images)",
      "  --model    OpenAI image model (default: gpt-image-1.5)",
      "  --size     Image size, e.g. 1024x1024, 1536x1024, 1024x1536",
      "  --quality  auto|low|medium|high (default: auto)"
    ].join("\n")
  );
};

if (hasFlag("--help") || hasFlag("-h")) {
  usage();
  process.exit(0);
}

const prompt = readArg("--prompt");
if (!prompt || !prompt.trim()) {
  console.error("--prompt is required");
  usage();
  process.exit(1);
}

const model = readArg("--model", DEFAULT_MODEL);
const size = readArg("--size", DEFAULT_SIZE);
const quality = readArg("--quality", DEFAULT_QUALITY);
const outArg = readArg("--out");

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outputPath = outArg
  ? resolve(outArg)
  : resolve(DEFAULT_OUTPUT_DIR, `${timestamp}-image.png`);

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  console.error("OPENAI_API_KEY is required");
  process.exit(1);
}

const payload = {
  model,
  prompt,
  size,
  quality
};

const response = await fetch("https://api.openai.com/v1/images/generations", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    authorization: `Bearer ${apiKey}`
  },
  body: JSON.stringify(payload)
});

if (!response.ok) {
  const details = await response.text();
  console.error(`image generation failed (${response.status}): ${details}`);
  process.exit(1);
}

const json = await response.json();
const b64 = json?.data?.[0]?.b64_json;
if (!b64) {
  console.error("image generation response missing data[0].b64_json");
  process.exit(1);
}

const bytes = Buffer.from(b64, "base64");
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, bytes);

console.log(
  JSON.stringify(
    {
      ok: true,
      model,
      size,
      quality,
      output: outputPath
    },
    null,
    2
  )
);
