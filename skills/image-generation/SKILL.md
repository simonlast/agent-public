---
name: image-generation
description: Generate images from prompts via the latest OpenAI Images API using a local CLI.
---

# Image Generation

## Goal
Generate high-quality images from text prompts using OpenAI's current images generation API.

## API Reference (Official)
- https://platform.openai.com/docs/guides/image-generation
- https://platform.openai.com/docs/api-reference/images/create

Current recommended model in docs: `gpt-image-1.5`.

## Setup
```bash
cd <repo-root>/skills/image-generation
npm run install:local
```

## Required Env
- `OPENAI_API_KEY`

## Commands
```bash
cd <repo-root>/skills/image-generation

# Basic
npm run imggen -- --prompt "A cinematic sunrise over Maui with calm ocean water"

# Explicit output file
npm run imggen -- --prompt "Minimalist line-art espresso cup icon" --out /tmp/espresso.png

# Model/size/quality
npm run imggen -- --prompt "A modern living room with warm natural light" --model gpt-image-1.5 --size 1536x1024 --quality high
```

## Notes
- Output defaults to: `<repo-root>/skills/image-generation/downloads/generated-images/`
- Default model: `gpt-image-1.5`
- Default size: `1024x1024`
- Default quality: `auto`
