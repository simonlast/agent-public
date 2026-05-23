---
name: music-generation
description: Generate short original music and rendered audio files with a SuperCollider-first workflow, then send outputs over Telegram.
---

# Music Generation

## Goal
Create original rendered music on the Mac mini using SuperCollider, keep the workflow reproducible in-repo, and deliver audio files via Telegram.

## Primary Engine
- Use **SuperCollider** for synthesis and offline rendering.
- Current install path:
```bash
/Applications/SuperCollider.app/Contents/MacOS/sclang
/Applications/SuperCollider.app/Contents/Resources/scsynth
```

## Working Project
Use the existing sandbox project:
- Project: `<repo-root>/projects/music-render-test`
- Outputs: `<repo-root>/projects/music-render-test/out`

## Current Workflow
1. Write or update a `.scd` script under `projects/music-render-test/`.
2. Prefer **offline non-realtime render** with `Score.recordNRT`.
3. Render to WAV under `out/`.
4. Validate with `ffprobe`.
5. Send the file through the Telegram skill.
6. Commit and push meaningful workflow changes.

## Commands
Render a script:
```bash
cd <repo-root>/projects/music-render-test
/Applications/SuperCollider.app/Contents/MacOS/sclang render_devotional_longform.scd
```

Inspect output:
```bash
ffprobe -v error -show_entries format=duration,size -of default=nw=1 out/devotional_longform.wav
```

Send to Telegram:
```bash
cd <repo-root>/skills/telegram
npm run send:file -- <repo-root>/projects/music-render-test/out/devotional_longform.wav --caption "caption text"
```

## Composition Defaults
- Prefer original music, not direct imitation of living artists.
- Safe alternative: describe mood, instrumentation, structure, region, or era at a high level.
- For requested structure, separate layers explicitly:
  - low bass
  - middle harmonic/chord flow
  - upper melody
- Use simple algorithmic patterns first:
  - repeating modal cells
  - rotating chord inversions
  - small melodic degree sequences
  - slow parameter drift instead of randomness-heavy systems

## Synthesis Defaults
- Start with layered sine waves unless the user asks otherwise.
- Put spaciousness in a dedicated reverb bus instead of adding noisy tone layers.
- Prefer long envelopes and overlapping events for "flowing" textures.
- Use `GVerb` conservatively for long tails in offline renders.

## Example Script Pattern
- Keep render scripts in the working project directory.
- Name scripts by output purpose, for example `render_theme_test.scd`.
- Keep rendered output under that project's `out/` directory.

## Constraints
- Keep outputs deterministic and reproducible.
- Keep project outputs under `projects/music-render-test/out/`.
- Prefer WAV for master output; convert only if delivery size becomes a problem.
- If a render hangs, simplify the reverb or reduce event density before retrying.
