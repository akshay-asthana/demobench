# DemoBench Open Source

**A self-hostable, one-shot AI model benchmark engine.**

Give every model the same prompt, exactly once, and compare what comes back.
Runs entirely on your machine, against your own API keys, storing everything in a
local SQLite file.

No authentication. No accounts. No telemetry. No Docker. No cloud.

> This is the engine, not the community site. The hosted product — with voting,
> comments, and public leaderboards — is a separate application.

---

## Table of contents

- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Folder structure](#folder-structure)
- [Benchmark packs](#benchmark-packs)
- [Adding a provider](#adding-a-provider)
- [Adding a model](#adding-a-model)
- [Settings](#settings)
- [Self-hosting](#self-hosting)
- [Extending the engine](#extending-the-engine)

---

## What it does

- Write and organise prompts, with folders, tags, search, and filters.
- Select any combination of models across five providers and run them **all at
  once**, each getting exactly one attempt.
- Compare the results side by side: rendered artifact, raw source, tokens,
  latency, time-to-first-token, and estimated cost.
- Export any artifact as a standalone `.html` file.
- Revisit every previous run. Nothing is thrown away.
- Import and export **benchmark packs** — portable prompt definitions, as JSON.

The benchmark target is a **single self-contained HTML artifact**: markup,
styles, and script in one file. No build step, no packages, no server. Artifacts
render in a sandboxed iframe with scripts enabled and network access denied.

---

## Quick start

**Requirements:** Node.js ≥ 20.9. That's it.

```bash
git clone <this-repo> demobench && cd demobench
npm install
npm run dev            # http://localhost:3000
```

Open **Settings**, paste in at least one provider API key, and run your first
prompt.

### Your database

DemoBench keeps everything in **one SQLite file that belongs to you**, created on
first boot at `./data/demobench.db`. There is no migration step, no Docker, no
cloud, and no database server to install — `npm run dev` makes the file, creates
the tables, and that is the whole of the setup.

A few consequences worth knowing:

- **Nothing ships with a database.** The repository has none, and `.gitignore`
  excludes `data/`, `*.db` and `*.sqlite` — so your prompts, your runs, your
  generated artifacts and your **API keys** cannot be committed by accident. If
  you fork this repo, keep those rules.
- **The file is the backup.** Stop the app and copy `data/demobench.db`
  somewhere. That is a complete backup, including the keys.
- **Move it wherever you like** with `DATABASE_PATH`. The parent directory is
  created for you.

  ```bash
  DATABASE_PATH=/var/lib/demobench/demobench.db npm run dev
  ```

- **Start over** by deleting the file. The next boot creates a fresh one — you
  will need to re-enter your API keys.

The current location is shown on the Settings page, so you always know which file
you are looking at.

### Providers

| Provider | Get a key |
| --- | --- |
| OpenAI | <https://platform.openai.com/api-keys> |
| Anthropic | <https://console.anthropic.com/settings/keys> |
| Google Gemini | <https://aistudio.google.com/app/apikey> |
| OpenRouter | <https://openrouter.ai/keys> — reaches DeepSeek, Qwen, Llama |
| xAI | <https://console.x.ai> |

Keys are stored in your local SQLite database and sent only to the provider they
belong to. The app never displays a key back to you — only its last four
characters — and no key is ever serialised into a page sent to your browser.

---

## How it works

### The rules

1. **Identical input.** Every model gets the same system prompt and the same user
   prompt. The rules of the benchmark — the *artifact contract* (one
   self-contained HTML file), the *one-shot instruction*, and the reserved
   Escape key — are sent as the **system prompt**, so the user message is
   exactly the prompt you wrote and nothing else.
2. **One shot.** One request per model. There is no retry in the generation path.
3. **Failure is a result.** A model that returns no valid HTML is recorded as
   failed, with its raw response kept so you can see what it actually said.

### The honest caveat

Several frontier models — Claude Opus 4.8/4.7, Sonnet 5, Fable 5, and the GPT-5
family — **reject `temperature` and `top_p` with an HTTP 400.** DemoBench omits
sampling parameters for those models and tells you so on the result, rather than
claiming every model received an identical request.

### The `provider:modelId` composite key

A run target is a `(provider, modelId)` pair. `claude-opus-4-8` via Anthropic and
the same model via OpenRouter are **two distinct targets** — different latency,
different price — and you can put both in the same run to compare the gateway
against the first-party API.

### Artifact sandboxing

Generated HTML is untrusted. It renders in an iframe with `allow-scripts` but
deliberately **without `allow-same-origin`** — granting both would let the
artifact remove its own sandbox. A CSP with `connect-src 'none'` is injected into
every artifact, so a model that ignores the "no external resources" rule cannot
reach the network.

---

## Folder structure

```
demobench-opensource/
├── apps/demobench-opensource/
│   └── src/
│       ├── app/
│       │   ├── page.tsx          # Dashboard
│       │   ├── prompts/          # Library, editor, runner
│       │   ├── runs/             # History + side-by-side comparison
│       │   └── settings/         # Keys, concurrency, theme, database
│       ├── components/
│       └── lib/actions/          # Server actions
└── packages/
    ├── shared/     # types, Zod schemas, taxonomy, one-shot instruction
    ├── utils/      # formatting, slugify, concurrency
    ├── models/     # catalog, pricing, 5 provider adapters
    ├── runner/     # one-shot orchestration
    ├── renderer/   # HTML extraction, CSP, sandboxed iframe
    ├── ui/         # design tokens, light + dark themes, primitives
    └── database/   # Drizzle + better-sqlite3
```

---

## Benchmark packs

A pack is a portable JSON file containing prompts and their metadata — title,
description, category, difficulty, tags, generation parameters.

**Packs never contain generated outputs.** This is deliberate. A pack is meant to
be re-run on *your* keys and *your* models. Shipping someone else's HTML would
let a pack carry numbers nobody can verify, and would turn a few kilobytes of
prompts into megabytes of artifacts.

Import and export from the **Prompts** page. Importing skips any prompt whose
title already exists, so re-importing the same pack is safe.

```json
{
  "formatVersion": 1,
  "name": "Front-end classics",
  "benchmarks": [
    {
      "title": "Tetris Game",
      "slug": "tetris-game",
      "prompt": "Build a Tetris game with score, next piece preview and keyboard controls.",
      "description": null,
      "difficulty": "hard",
      "category": "games",
      "tags": ["canvas", "game", "javascript"]
    }
  ]
}
```

---

## Adding a provider

1. **Describe it** in `packages/shared/src/providers.ts` — add the id to
   `PROVIDER_IDS` and an entry to `PROVIDERS`.
2. **Write the adapter** in `packages/models/src/adapters/`, implementing
   `ModelAdapter`. If the provider speaks OpenAI's Chat Completions format, it is
   one line: `createOpenAICompatibleAdapter('yourprovider')`.
3. **Register it** in `packages/models/src/registry.ts`.
4. **Add its models** to the catalog.

Nothing else branches on provider identity. The Settings page and the model
picker read `PROVIDERS` and pick up the new entry automatically.

## Adding a model

Add a `ModelDescriptor` to `packages/models/src/catalog.ts`:

```ts
{
  id: 'gpt-6',                    // exactly what the wire API expects
  provider: 'openai',
  name: 'GPT-6',
  family: 'OpenAI',
  contextWindow: 400_000,
  maxOutputTokens: 128_000,
  pricing: { input: 1.25, output: 10 },   // USD per million tokens
  supportsStreaming: true,
  reasoning: true,
  supportsSamplingParams: false,  // true unless the model 400s on temperature
}
```

Pricing here is the only source of truth for cost estimates. A model not in the
catalog can still be run, but shows as **unpriced** rather than free.

---

## Settings

| Setting | Notes |
| --- | --- |
| **API keys** | Per provider. Stored in SQLite. Leave blank and save to remove. |
| **Base URL** | Optional per-provider override, for proxies and gateways. |
| **Concurrency** | Models run at once (default 4). Higher is faster, but a rate-limited model counts as a **failure** — it is never retried. |
| **Theme** | Light, dark, or system. Stored in your browser. |
| **Database location** | Shown on the page. Override with `DATABASE_PATH`. |

---

## Self-hosting

The app is a standard Next.js server plus one SQLite file.

```bash
npm install
npm run build
npm run start          # http://localhost:3000
```

**Persisting data.** Everything — prompts, runs, artifacts, API keys — lives in
one file, `./data/demobench.db` by default. Point `DATABASE_PATH` at a mounted
volume to keep it across restarts, and back it up by copying the file.

```bash
DATABASE_PATH=/var/lib/demobench/demobench.db npm run start
```

**A note on exposure.** This app has **no authentication**, by design — it is a
single-operator tool. Anyone who can reach the port can read your API keys'
last four characters, spend your credits, and delete your data. Run it on
localhost, or behind a reverse proxy that authenticates, or on a private network.
Do not put it on the public internet.

`better-sqlite3` is a native addon and is marked external in `next.config.ts`;
if you deploy to a platform that rebuilds native modules, that step must run.

---

## Extending the engine

**Change the benchmark target.** The artifact contract is a constant —
`ARTIFACT_INSTRUCTION` in `packages/shared/src/benchmark.ts`. Change it and you
change what models are asked to produce. You will also want to revisit
`extractHtml()` in `packages/renderer/src/extract.ts`, which knows how to pull an
HTML document out of a model's prose.

**Change the one-shot rule.** `ONE_SHOT_INSTRUCTION`, same file. Note that the
runner has no retry path at all — adding retries means editing
`packages/runner/src/run.ts` and accepting that the result is no longer a
one-shot benchmark.

**Add a metric.** Results are written in `src/lib/actions/run.ts` from the
runner's `TargetOutcome`. Add a column in `packages/database/src/schema.ts` and a
field on the outcome, and it flows through.

**Stream live output.** `packages/runner` already exposes an SSE encoder
(`createRunnerStream`, `SSE_HEADERS`) and the runner emits `result.delta` events
per token. Wire it to a route handler to render tokens as they arrive. The
current implementation deliberately uses a server action instead: on a local
single-user tool, a run that has already cost money should not be lost because a
browser tab closed.

---

## Licence

MIT.
