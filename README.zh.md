# dsh-token-viewer

DeepSeek Harness 网页端 **CC Switch 风格 Token 消耗统计**插件。纯只读界面：数据来自 host 已算好的会话投影 + 一次余额读取；不添加任何提示词内容、工具或提供方请求。

> **一键安装：**
> ```
> dsh plugin add qwert702/dsh-token-viewer
> ```
> 重启 harness、刷新网页后，点击侧边栏面板列表里的 **Token** 图标；账号余额同时以 chip 形式显示在侧边栏底部。
>
> 要通过 **Plugins → Discover → Manage index sources** 接收更新，添加索引地址：
> `https://raw.githubusercontent.com/qwert702/dsh-token-viewer/main/plugin-index.json`

适配官方 **0.2.0-rc.2**（并兼容 0.1.6+——slot 名、投影 API 与服务契约在这些版本间均未变化；**v0.3.0** 起改用 loader 注入的插件 `Config` 导出作为配置通道，取代已移除的 `settings.register`）。早期版本会禁用官方 `ui-sidebar` 插件、fork 它的 `sidebar.workspaces.header` 插槽；该插槽在 0.1.6 已移除，因此 **v0.2.1 起不再覆盖任何官方插件**，改为注册进原生插槽。跑旧版 harness 请锁 v0.2.0。**v0.4.2** 在 0.2.0-rc.2 依赖树上重跑验证：`node test/smoke.cjs` 与 63 条组件测试（vitest，7 个 spec）全绿，`node scripts/build-client.mjs` 重建产物与 `lib/` 完全一致。**v0.5.0** 把主面板改成满高仪表盘，并修复「全部」范围的分桶、抽屉关闭时的后台重算、旧会话兜底与时间范围过期问题。**v0.5.1** 把六个插槽拆成五个独立的表面子插件（`src/client/plugins/`），由根插件组合挂载，也可单独 import 使用。**v0.6.0** 在统计抽屉头部增加当前时间范围的 CSV 导出。**v0.6.1** 增加请求日志搜索/模型筛选，仪表盘今日与近 7 天卡片带「较上期」对比。**v0.6.2** 记录折叠跳过窗口外的 usageLog，减少仪表盘周期性重算。**v0.6.3** 关闭抽屉时保留时间范围与 Tab 选择。**v0.7.0** 增加自定义起止日期与今日/本月预算卡片。**v0.8.0** 增加自定义价表覆盖与低余额提醒。**v0.9.0** 把鲸鱼娘拆成独立子插件并支持用户关闭（× 或面板开关，选择持久化）。**v0.9.1** 在插件管理器的组件行增加设置页（鲸鱼娘开关）。

## 功能

- **主面板仪表盘** — 侧边栏全局面板列表里的 **Token** 行；点击后主区打开一个铺满中心栏的仪表盘：头部固定（标题、累计用量、账号余额与刷新、用量详情入口），内容区独立滚动。四张指标卡（累计真实消耗、今日消耗、近 7 天请求、缓存命中率）+ 近 7 天趋势柱图 + 四桶构成条 + 按会话表格（点击行打开会话）；今日与近 7 天卡片带「较上期」变化；配置预算后显示今日/本月预算进度；无用量时显示居中空态。
- **组件设置页** — **Plugins → Installed → Token 组件** 的齿轮打开设置页：鲸鱼娘开关 + 预算/提醒只读摘要；设置页通过 `plugins.row.config` 注册，键为 `dsh-token-viewer#ui-token-viewer`。
- **余额 chip** — 侧边栏底部常驻账号余额（宽栏显示完整金额，收起成轨道时显示货币符号）；点击打开统计抽屉。
- **鲸鱼娘宠物（可关闭）** — 右下角常驻一只社区二创的 Q 版鲸鱼娘立绘（来自 [dsh-whale-maid-mascot](https://github.com/yefeng7531/dsh-whale-maid-mascot)，CC BY-NC-SA 4.0），实时显示当前牌价时段：谷时闭眼睡觉（🌙 角标 + 💤 上浮），北京高峰时段睁眼冒汗（⚡ 角标）。悬浮提示当前时段、下一窗口倒计时与现行 flash 牌价；点击打开统计抽屉，抽屉展开时宠物自动让位。宠物是独立子插件（`src/client/plugins/pet/`），右下角 × 或主面板头部的「鲸鱼娘」按钮可关闭，选择存 `localStorage` 并在刷新后保留。
- **TokenDock** — 输入区上方悬浮条：当前会话计费输入（未缓存 + 缓存读 + 缓存写）、输出、缓存命中率、近似上下文占用率。
- **用量统计面板**（`shell.overlay` 抽屉，完整移植 CC Switch 用量看板口径）：
  - **按请求统计** — host 侧 `usageLog` 投影为每条上报用量的 assistant 步骤记录一条（提交时间、模型、四个 token 桶）；所有数字折叠自这些请求记录，而非会话累计值。投影按会话保留最近 10000 条（stateVersion 2），长会话的折叠与线上载荷到此封顶。
  - **Hero** — 真实消耗（新增输入 + 输出 + 缓存写 + 缓存读）、请求数、总成本，下排五卡 + 缓存命中率进度条。
  - **趋势图** — 按每条请求自身的提交时间分桶（当天按小时、多天按天、更长范围按周/月，空桶补零），四个 token 序列 + 虚线成本线；「全部」从最早一条记录起算，桶数封顶 400，不再从 1970 年逐日铺开。
  - **三个 Tab** — 请求日志（最新在前；点击行打开该会话）、按项目统计、含平均成本的按模型统计。
  - **请求日志筛选** — 会话/模型关键字搜索 + 模型下拉筛选，计数显示「匹配 / 总数」，导出 CSV 只导出当前筛选结果。
  - **CSV 导出** — 抽屉头部「导出 CSV」把当前时间范围内的请求日志（时间、会话、模型、四桶、成本）导出为带 BOM 的 UTF-8 CSV，Excel 可直接打开。
  - **状态保留** — 关闭再打开抽屉时保留上次选择的时间范围与 Tab。
  - **时间范围** — 当天 / 7天 / 14天 / 30天 / 全部 / 自定义，前五档与 CC Switch 完全一致（N−1 天前本地零点起）；自定义用两个日期选择器按本地日界切分。
- **按模型峰谷牌价计费** — 每条请求按其模型与提交时间计费：V4-Flash / V4-Pro 官方牌价（人民币/百万 tokens，缓存写按缓存未命中价），北京高峰（9–12 点、14–18 点）自动翻倍；带版本号的模型 id 前缀匹配，未知模型回退 V4-Flash 空闲价。牌价来自 `GET /api/billing/pricing`（统计抽屉拉取并以浏览器内置镜像表兜底），`PRICING_FALLBACK`（host 半区）保存当前牌价；profile 配置可用 `pricing` 数组覆盖或新增模型价（最长前缀匹配）。
- **余额路由** — `GET /api/billing/balance` 经 harness 凭据服务代理 DeepSeek `/user/balance`，API key 永不离开服务器。凭据引用（`apiKeyRef`，默认 `DEEPSEEK_API_KEY`）与提供方地址（`baseURL`）走 profile 中插件条目的 config，未配置时用默认值。

## 截图

![用量统计面板总览](docs/panel-overview.png)

![按模型统计 Tab](docs/panel-models.png)

![按项目统计 Tab](docs/panel-projects.png)

## 插槽布局

共七个注册：六个原生插槽表面 + 一个 `plugins.row.config` 设置页（见 `src/client/index.ts`）。

| 插槽 | 界面 | Id |
| --- | --- | --- |
| `sidebar.panellist` | 面板行 + 图标 | `token` |
| `main` | 面板页（其 `key` 必须等于面板行的 `id`） | `token` |
| `sidebar.footer.action` | 余额 chip | `token-viewer-balance` |
| `conversation.input.dock` | 实时用量条 | `token-viewer` |
| `shell.overlay` | 统计抽屉 | `token-viewer-detail` |
| `shell.overlay` | 鲸鱼娘宠物 | `token-viewer-pet` |
| `plugins.row.config` | 组件设置页（鲸鱼娘开关） | `dsh-token-viewer#ui-token-viewer` |

## 仓库结构

- `src/index.ts` — host 半区源码（余额 + 定价路由，`modelUsage` / `usageLog` 会话投影，均带 `wire` 视图供浏览器读取）。**`src` 是唯一真源。**
- `src/client/**` — 浏览器半区源码：上述六个插槽入口、组件与 CSS Modules。`src/client/plugins/` 下是五个独立表面插件（`panel` / `balance-chip` / `dock` / `drawer` / `pet`），每个都有自己的 `name`、`inject` 和 `apply`，由 `src/client/index.ts` 作为组合根挂载，并可从入口单独 import 挂载。
- `lib/index.js`、`lib/client.js` — harness 实际加载的构建产物。刻意入库，使 `dsh plugin add` 无需构建步骤即可用。
- `scripts/build-client.mjs` — `node scripts/build-client.mjs`：用 esbuild 构建两个半区（`src/index.ts` → `lib/index.js`，`src/client/index.ts` → `lib/client.js`）。`react` 与 harness 其余静态浏览器模块保持 external；`.module.css` 经内置的小型 CSS Modules 插件处理：作用域化类名，并在物化时注入 `<style data-plugin data-plugin-css>`。
- `test/smoke.cjs` — `node test/smoke.cjs`：免 harness 冒烟测试。在 `vm` 沙箱里 stub `window.__ModuleLoader__`，对录制式插槽注册表跑 `apply()`，用 stub kit 渲染每个组件，并真实 import host 半区。

TypeScript monorepo 源码（提取自 `deepseek-ai/deepseek-harness`）保存在 `archive/monorepo-src` 分支。

## 预算

在 profile 的插件条目 config 里设置日/月上限（人民币；0 表示不启用）：

```yaml
- id: ui-token-viewer
  config:
    budget:
      daily: 5
      monthly: 100
```

host 通过 `GET /api/billing/budget` 下发；主面板显示今日与本月预算进度，超出后卡片变红并显示「已超预算」。

`balanceWarnBelow` 设置余额提醒线（0 表示关闭）：余额低于该值时，侧边栏余额 chip 与面板余额行变红。

## 自定义价表

`pricing` 数组按模型 id 或前缀覆盖/新增牌价（CNY / 百万 tokens；`peakMultiplier` 默认 2）：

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

匹配规则与内置表一致：最长前缀优先；未知模型仍回退 V4-Flash 谷时价。

## 模型牌价

`src/index.ts` 中的 `PRICING_FALLBACK`（构建进 `lib/index.js`）保存当前 DeepSeek 牌价；面板会请求 `GET /api/billing/pricing`，优先采用官方定价页数据，不可达时静默回退内置表。统计抽屉把路由返回的牌价安装为计费表并随之重算成本；浏览器在 `src/client/derive.ts` 里镜像同一份 `MODEL_PRICING_FALLBACK`，路由不可达时退到相同牌价而非凭空估计。按会话列表与输入条悬浮条仍按 V4-Flash 空闲价估算——它们是缺少逐请求时间的聚合近似值。

## License

MIT，**唯一例外**是 `src/client/plugins/pet/assets/whale-maid.png`（已内联进 `lib/client.js`）：社区二创的 Q 版 DeepSeek 鲸鱼娘，来自 [yefeng7531/dsh-whale-maid-mascot](https://github.com/yefeng7531/dsh-whale-maid-mascot)，原图发布于 [bilibili opus/1231977657712771073](https://www.bilibili.com/opus/1231977657712771073)，适用 **CC BY-NC-SA 4.0**（非商业使用、相同方式共享；仅等比缩放到 135×240）。详见 `src/client/plugins/pet/assets/SOURCE.md`。
