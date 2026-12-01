# NPAO — Schedule and Goal Manager

NPAO classifies work as **Necessity, Priority, Anxiety, Opportunity**, then turns goals into a realistic schedule. This repository is a portable skill you can drop into any agent repo, plus a small agent backend that can run as a platform.

The previous classification-only skill is preserved at [`legacy/SKILL.v1.md`](legacy/SKILL.v1.md).

## What it does

- Interviews you one question at a time: goals, commitments, investment, and resources.
- Agrees a weekly time allocation per goal (for example, “Update my site: 2 hours/week”).
- Classifies tasks **N → A → P → O** (Anxiety is cleared before Priority).
- Reads your Google or Outlook calendar, or falls back to an `.ics` export.
- Plans only **80% of free time**, leaving a 20% buffer.
- Time-boxes every task to **15, 30, 60, or 120 minutes** and places Deep Work in contiguous free slots.
- Creates matching tasks in Asana, Jira, Monday, or a CSV/markdown export.
- Shows the plan and waits for approval before writing anything.
- Links each calendar event to its project-management task with the same name, duration, timing, and a shared `NPAO-YYYYMMDD-##` ID.
- Supports a weekly review and an optional recurring check-in.

## Install the skill in any repo

From a clone of this repository:

```bash
./install.sh --target cursor --dir /path/to/your/repo
```

`--target` may be `claude`, `cursor`, `codex`, `agents`, or `all`.

One-liner (after this branch is merged to `main`):

```bash
curl -fsSL https://raw.githubusercontent.com/diamitani/npao_4ds_framework-skill/main/install.sh | bash -s -- --target cursor --dir .
```

Until it is merged, pass the branch ref:

```bash
curl -fsSL https://raw.githubusercontent.com/diamitani/npao_4ds_framework-skill/feat/schedule-manager-platform/install.sh | bash -s -- --ref feat/schedule-manager-platform --target cursor --dir .
```

npx, no npm publish required:

```bash
npx --yes github:diamitani/npao_4ds_framework-skill --target cursor --dir .
```

Or download [`packages/npao.skill.zip`](packages/npao.skill.zip), unzip it, and run `./install.sh --target <adapter> --dir <repo>`. Rebuild the zip with `npm run build:zip` (or `bash scripts/build-skill-zip.sh`).

### What each target installs

| Target | Files |
|---|---|
| `claude` | `.claude/skills/npao/SKILL.md` |
| `cursor` | `.cursor/skills/npao/SKILL.md` and `.cursor/rules/npao.mdc` |
| `codex` | `skills/npao/SKILL.md` and an NPAO section in `AGENTS.md` |
| `agents` | `skills/npao/SKILL.md` and an NPAO section in `AGENTS.md` |
| `all` | every adapter above |

The canonical skill text lives at `skills/npao/SKILL.md` (also mirrored at the repo root `SKILL.md`).

### Uninstall

```bash
./install.sh --uninstall --target all --dir /path/to/your/repo
```

The installer only removes the NPAO skill files it added. For `AGENTS.md` it deletes the marked `<!-- NPAO-SKILL:START -->` … `<!-- NPAO-SKILL:END -->` section and leaves the rest of the file alone.

## Agent backend

The `server/` app is a TypeScript [Hono](https://hono.dev/) service. It implements the interview, planner, approval gate, calendar and project-management adapters, and weekly review.

```bash
cd server
cp .env.example .env
npm install
npm test
npm run dev
```

The API listens on `http://localhost:8787` (or `PORT`).

### HTTP API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness |
| `POST` | `/v1/interviews` | Start the interview |
| `GET` | `/v1/interviews/:id` | Read interview state |
| `POST` | `/v1/interviews/:id/answers` | Submit the current step’s answer |
| `POST` | `/v1/calendar/free-slots` | Read free time (`calendar`: `google`, `outlook`, or `ics`) |
| `POST` | `/v1/plans` | Build a **draft** plan from tasks + `freeSlots` |
| `GET` | `/v1/plans/:id` | Read a plan |
| `POST` | `/v1/plans/:id/approve` | Mark the draft approved |
| `POST` | `/v1/plans/:id/write` | Create calendar events and PM tasks (**refuses** unless approved) |
| `POST` | `/v1/reviews` | Weekly review → a new draft plan |

`POST /v1/plans` example:

```json
{
  "interviewId": "int-…",
  "freeSlots": [
    { "start": "2026-12-07T15:00:00.000Z", "end": "2026-12-07T19:00:00.000Z" }
  ],
  "tasks": [
    { "name": "Renew domain", "class": "N", "durationMin": 15 },
    { "name": "Update my site", "class": "P", "durationMin": 120 }
  ]
}
```

If `class` is omitted, the server uses keyword heuristics. Set `NPAO_LLM_ENABLED=true` and an API key to classify with an OpenAI-compatible model instead.

`POST /v1/plans/:id/write` example:

```json
{
  "calendar": "google",
  "pm": "asana",
  "timeZone": "America/Chicago",
  "projectId": "your-asana-project-gid"
}
```

Use `"calendar": "ics"` and `"pm": "markdown"` or `"csv"` when no live connector is configured. The write response includes event/task IDs, URLs when the vendor provides them, and `.ics` / markdown / CSV bodies for the fallbacks.

Plans stay in memory in this MVP. Put a store in front of `MemoryStore` before running more than one instance.

### Deploy

Do not commit secrets. Copy `server/.env.example` and fill in OAuth client credentials and API tokens on the host.

**Docker**

```bash
cd server
docker build -t npao-agent .
docker run --rm -p 8787:8787 --env-file .env npao-agent
```

**Vercel**

Set the project root to `server/`. The Hono app is exported from `src/app.ts` and `api/index.ts`. Add the same environment variables in the Vercel project settings. This is a starting point; you may want a persistent store before using it in production.

**Cloudflare Workers**

`src/worker.ts` re-exports the Hono app as the default fetch handler. Point Wrangler at it, set secrets with `wrangler secret put`, and swap the in-memory store for KV or D1 when you outgrow a single isolate.

## License

MIT License — See [LICENSE](LICENSE) for details.
