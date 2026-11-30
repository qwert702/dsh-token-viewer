# dsh-token-viewer

CC Switch-style token consumption statistics for the **DeepSeek Harness Web GUI**. Read-only surfaces over the harness's host-computed projections plus one balance read; the plugin adds no prompt content, tools, or provider requests.

> **Install (one command):**
> ```
> dsh plugin add qwert702/dsh-token-viewer
> ```
> Restart the harness, refresh the web page, then click the **Token** icon in the sidebar panel list; the account balance also shows up as a chip at the bottom of the sidebar.
>
> To receive updates through **Plugins → Discover → Manage index sources**, add this index URL:
> `https://raw.githubusercontent.com/qwert702/dsh-token-viewer/main/plugin-index.json`

Targets harness **0.2.0-rc.2** (and 0.1.6+ — slot names, projection APIs, and service contracts are unchanged between those releases; **v0.3.0** switches to the loader-applied plugin `Config` export, the sanctioned config channel since the settings service became `SettingsForms`). Earlier versions of this plugin disabled the official `ui-sidebar` plugin and forked its `sidebar.workspaces.header` slot; that slot is gone in 0.1.6, so **v0.2.1 and later no longer override any official plugin** — it registers into the stock slots instead. On an older harness, pin v0.2.0. **v0.4.2** re-verified on the 0.2.0-rc.2 dependency tree: `node test/smoke.cjs` and 63 component tests (vitest, 7 specs) pass, and `node scripts/build-client.mjs` rebuilds `lib/` byte-identically. **v0.5.0** turns the main panel into a full-height dashboard and fixes the `all` trend bucketing, the background recompute while the drawer is closed, the per-session legacy fallback, and the stale range clock. **v0.5.1** splits the six slot entries into five independent surface sub-plugins (`src/client/plugins/`) composed by the root plugin and exported for standalone mounting. **v0.6.0** adds CSV export of the selected range from the statistics drawer. **v0.6.1** adds request-log search/model filtering and period-over-period changes on the dashboard's today and 7-day cards. **v0.6.2** skips out-of-window usageLog scans when folding records, so the dashboard's periodic recompute stays cheap. **v0.6.3** keeps the drawer's range and tab selection across close/reopen. **v0.7.0** adds a custom start/end range and today/monthly budget cards. **v0.8.0** adds profile price overrides and a low-balance warning. **v0.9.0** turns the whale pet into a self-contained sub-plugin with a persisted user toggle (corner × or the panel switch). **v0.9.1** adds the component's settings page in the Plugins manager (pet switch).

## Features

- **Main dashboard** — a **Token** row in the sidebar's global panel list; clicking it opens a full-height dashboard in the main area: a fixed head (title, cumulative usage, account balance with refresh, statistics-drawer entry) over an independently scrolling body with four metric cards (cumulative real consumption, today, requests over seven days, cache hit rate; today and 7d carry a period-over-period change), a seven-day trend bar chart, the four-bucket composition, a per-conversation table (clicking a row opens that session), and today/monthly budget progress when limits are configured; an empty state centres itself when nothing has billed yet.
- **Component settings** — the gear on the **Plugins → Installed → Token** component opens a settings page (pet switch plus a read-only budget/warning summary), registered through `plugins.row.config` under `dsh-token-viewer#ui-token-viewer`.
- **Balance chip** — the sidebar footer carries the live account balance (full amount when the sidebar is wide, a bare currency mark on the collapsed rail); clicking it opens the statistics drawer.
- **Whale-maid pet (optional)** — a bottom-right pet showing the active pricing tier: asleep with a moon badge and rising Z's through the off-peak windows, awake with a lightning badge through the Beijing peak windows. The tooltip shows the tier, the countdown to the next window boundary, and the currently applicable flash prices; clicking the pet opens the statistics drawer, and the pet tucks itself away while the drawer is open. It is a self-contained surface plugin (`src/client/plugins/pet/`) and can be dismissed with its corner × or the **Whale pet** toggle in the panel head; the choice persists in `localStorage`.
- **TokenDock** — a slim live strip above the composer showing the current session's billed input (uncached + cache read + cache write), output, cache hit rate, and approximate context occupancy.
- **Usage statistics panel** (drawer in `shell.overlay`, a faithful port of CC Switch's usage-dashboard method):
  - **Per-request statistics** — the host `usageLog` projection records one timestamped entry per reported assistant step (commit time, model, four token buckets); every figure folds these records, never cumulative session totals. The projection retains the newest 10,000 entries per session (stateVersion 2), so long-lived sessions stop growing the fold and the wire payload at that point.
  - **Hero** — real consumption (fresh input + output + cache write + cache read), request count, total cost, over a five-card breakdown row with a cache-hit-rate progress bar.
  - **Trend chart** — requests bucketed by their own commit time (hourly for the day, daily for short lookbacks, weekly/monthly for longer spans, empty buckets zero-filled), four token series plus a dashed cost line; `all` starts at the earliest record and caps at 400 buckets instead of materializing one per day since 1970.
  - **Three tabs** — request log (newest first; clicking a row opens that session), per-project statistics, and per-model statistics with average cost.
  - **Request-log filters** — session/model keyword search plus a model dropdown, with a matched/total count; CSV export writes the current filtered rows.
  - **CSV export** — the drawer header's **Export CSV** writes the current range's request log (time, session, model, four buckets, cost) as a BOM-prefixed UTF-8 CSV that Excel opens directly.
  - **Kept selection** — closing and reopening the drawer keeps the last range and tab.
  - **Range presets** — today / 7d / 14d / 30d / all / custom; the first five resolve exactly like CC Switch (local midnight of N−1 days back), and custom takes two date inputs split on local day boundaries.
- **Per-model peak/off-peak list pricing** — every request bills under its own model's provider list price (V4-Flash / V4-Pro, CNY per 1M tokens, cache writes at the cache-miss rate), split by the provider's Beijing peak windows (09:00–12:00 and 14:00–18:00, double the off-peak rate); versioned model ids match by prefix, unknown models fall back to the V4-Flash off-peak table. Prices come from `GET /api/billing/pricing` (fetched by the statistics drawer; the browser mirrors the built-in table as a fallback), and `PRICING_FALLBACK` in the host half holds the current list prices; the profile's `pricing` array can override or add models by longest-prefix match (see below).
- **Balance route** — `GET /api/billing/balance` proxies DeepSeek's `/user/balance` through the harness credentials service; the API key never leaves the server. The credential reference (`apiKeyRef`, default `DEEPSEEK_API_KEY`) and provider base URL (`baseURL`) ride the plugin entry's config in the profile (defaults apply when unset).

## Screenshots

![Usage statistics panel overview](docs/panel-overview.png)

![Per-model statistics tab](docs/panel-models.png)

![Per-project statistics tab](docs/panel-projects.png)

## Slot layout

Seven registrations: six stock-slot surfaces plus the `plugins.row.config` settings page (see `src/client/index.ts`):

| Slot | Surface | Id |
| --- | --- | --- |
| `sidebar.panellist` | panel row + icon | `token` |
| `main` | panel page (its `key` must equal the row's `id`) | `token` |
| `sidebar.footer.action` | balance chip | `token-viewer-balance` |
| `conversation.input.dock` | live token strip | `token-viewer` |
| `shell.overlay` | statistics drawer | `token-viewer-detail` |
| `shell.overlay` | whale-maid pet | `token-viewer-pet` |
| `plugins.row.config` | component settings (pet switch) | `dsh-token-viewer#ui-token-viewer` |

## Repo layout

- `src/index.ts` — host half source (balance + pricing routes, `modelUsage` / `usageLog` session projections, all with `wire` views so the browser can read them). **`src` is the single source of truth.**
- `src/client/**` — browser half source: the six slot entries above, their components, and their CSS Modules. `src/client/plugins/` holds five independent surface plugins (`panel` / `balance-chip` / `dock` / `drawer` / `pet`), each with its own `name`, `inject`, and `apply`; `src/client/index.ts` is the composition root and also exports every surface plugin for standalone mounting.
- `lib/index.js`, `lib/client.js` — the built artifacts the harness actually loads. Committed on purpose so `dsh plugin add` works with no build step.
- `scripts/build-client.mjs` — `node scripts/build-client.mjs`: esbuild builds both halves (`src/index.ts` → `lib/index.js`, `src/client/index.ts` → `lib/client.js`). `react` and the harness's other static browser modules stay external; `.module.css` goes through a small built-in CSS Modules plugin that scopes class names and injects a `<style data-plugin data-plugin-css>` tag at materialization.
- `test/smoke.cjs` — `node test/smoke.cjs`: harness-free smoke test. It stubs `window.__ModuleLoader__` in a `vm` sandbox, runs `apply()` against a recording slot registry, renders every component against a stub kit, and imports the host half for real.

The TypeScript monorepo source (extracted from `deepseek-ai/deepseek-harness`) lives on the `archive/monorepo-src` branch.

## Budgets

Set daily/monthly limits (CNY; 0 disables a card) on the plugin entry's config:

```yaml
- id: ui-token-viewer
  config:
    budget:
      daily: 5
      monthly: 100
```

The host serves them at `GET /api/billing/budget`; the dashboard shows today/monthly progress and switches the card to the error colour past the limit.

`balanceWarnBelow` sets the low-balance warning line (0 disables it): below that figure the sidebar chip and the panel's balance row turn red.

## Custom pricing

The `pricing` array overrides or adds model prices by id/prefix (CNY per 1M tokens; `peakMultiplier` defaults to 2):

```yaml
- id: ui-token-viewer
  config:
    pricing:
      - model: my-model
        inputPerM: 2
        outputPerM: 3
        cacheReadPerM: 0.1
        cacheWritePerM: 2
        peakMultiplier: 2
```

Matching follows the built-in table: the longest prefix wins, and unknown models still fall back to V4-Flash off-peak.

## Model pricing

`PRICING_FALLBACK` in `src/index.ts` (built into `lib/index.js`) holds the current DeepSeek list prices; the panel fetches `GET /api/billing/pricing`, which prefers the provider's official pricing page when reachable and falls back to the built-in table otherwise. The statistics drawer installs the route's rows as its active billing table and re-folds its costs when they land; the browser carries the same rows as `MODEL_PRICING_FALLBACK` in `src/client/derive.ts`, so an unreachable route degrades to the same prices instead of inventing any. The per-session list and the composer dock keep billing at the flash off-peak floor — those figures are aggregate estimates without per-request times.

## License

MIT, **except** `src/client/plugins/pet/assets/whale-maid.png` (embedded into `lib/client.js`): the community's chibi DeepSeek whale-maid, from [yefeng7531/dsh-whale-maid-mascot](https://github.com/yefeng7531/dsh-whale-maid-mascot), originally published at [bilibili opus/1231977657712771073](https://www.bilibili.com/opus/1231977657712771073), licensed **CC BY-NC-SA 4.0** (non-commercial use only, share-alike; only rescaled to 135×240). See `src/client/plugins/pet/assets/SOURCE.md`.
