# dsh-session-fts

[![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/xuhuaiqu/dsh-session-fts)

DeepSeek Harness（DSH）的本地会话全文搜索插件：中文按字面子串命中，支持时间范围筛选，同时提供搜索页面和智能体工具。

0.3.12 兼容修复：HTTP 检索路由复用 core 0.2.3 Connection 的来源与身份准入，并保留旧接口。无效身份、非 owner、未知结果或异常安全拒绝；不更改检索、索引或 schema。

仓库：[DeeliN221/dsh-session-fts](https://github.com/DeeliN221/dsh-session-fts) · 安装：`dsh plugin --profile web add ./dsh-session-fts-0.3.12.tgz`（Release 产物）。

DeepSeek Harness（DSH）的本地分层会话搜索插件：标题、中文全文和多语言语义搜索，共用时间范围与工作区筛选。

本仓库基于 [xuhuaiqu/dsh-session-fts](https://github.com/xuhuaiqu/dsh-session-fts) 的 MIT 版本维护扩展，保留上游署名与许可证。DeeliN221 持有版权的原创改动采用 [MITNC-1.0](LICENSE-MITNC)。安装本 fork 的版本化发布物，见 [分层搜索说明](docs/LAYERED-SEARCH.md)；上游安装命令只安装原版全文功能。

Local full-text search over earlier DeepSeek Harness sessions, with reliable Chinese matching, time-range filters, a unified workspace search dialog, and an agent tool. [English summary](#english).


## 为什么需要它

DSH 内置的会话搜索后端用的是 SQLite FTS5 的 `unicode61` 分词器，它把一段不带空格的中文当成一个词，所以句子中间的中文词基本搜不到。在同一批文档上对比内置索引和本插件的逐字分词方案：

| 关键词 | 子串实际出现 | 内置索引命中 | 逐字分词命中 |
|---|---|---|---|
| 全文搜索 | 11 | 0 | 11 |
| 搜索 | 147 | 40 | 147 |
| 插件 | 161 | 62 | 161 |

这批文档包含工具输出。本插件默认不索引工具输出，所以默认配置下实际命中数会更少，但仍然与子串扫描一致。设计细节和更多实测见 [技术方案](docs/DESIGN.md)。

内置搜索默认关闭，侧栏界面上也没有时间范围选项。

## 功能

- **本地检索。** 全文索引默认在 `~/.dsh/session-fts.sqlite`，语义向量在相邻的 `.semantic.sqlite` 文件。优先使用缓存目录下完整的本地模型。缺少模型时首次使用会尝试下载，推理及检索在本机执行，不上传会话原文。索引只从会话日志派生，插件不会写会话日志。
- **跨设备全文。** 默认关闭。启用后，在会话搜索框选择“跨设备全文”会将关键词、设备标识和时间范围发给已配置的会话记忆服务。搜索同一用户、同一配置下已同步的对话，按相关度最多显示 20 条消息，多个关键词可命中其中任意一个。关闭搜索框后回到本机全文。中央服务不可用时可手动切回本机，智能体搜索工具仍只查本机。
- **分层搜索。** 标题只查询会话元数据；全文使用中文逐字 FTS5 索引；语义使用 multilingual-e5-small 量化模型和 sqlite-vec。首次语义查询会加载模型。页面在首批内容可查时自动搜索，索引完成后更新结果。模型加载默认最多等待 5 分钟，可用 `semantic.loadTimeoutMs` 调整。加载超时后可重新搜索，标题与全文仍可使用。
- **中文可用。** 入库前给每个中日韩字符两边加空格，让它成为单独的词元；查询编译成连续字符的短语，所以命中结果和字面子串一致。英文按单词匹配，结尾是字母或数字时也匹配前缀（`sqlite` 能找到 `sqlite3`）。
- **时间范围。** 今天、近 7 / 30 / 90 天、全部、自定义起止日期，默认近 30 天。
- **筛选和排序。** 本机搜索可指定工作区和是否包含子代理会话（默认开启）。标题结果按会话更新时间从新到旧排列。全文和语义搜索还可筛选发言方（我 / 助手 / 工具输出），按相关度或时间排序。
- **群任务。** 启用支持任务搜索的群聊插件后，输入任务号、分支、群名或标题，按上下键选择，回车打开。任务按更新时间和工作目录筛选，每次显示最多 20 条。“等你答复”只标在当前会话中有待答问题的执行任务上，待验收单独显示。搜索框打开期间会读取结果所在群的交互和消息。收到新消息后点“刷新结果”才更新列表，刷新前顺序和键盘焦点不变。打开前重新检查任务是否可访问，任务内容不写入会话索引。
- **统一搜索入口。** 点击工作区的“搜索会话”放大镜或使用 `session.search` 快捷键打开搜索框。默认搜索本机最近 30 天的全文。手机与桌面共用界面，筛选默认收起并展示当前条件。本机结果按会话分组，点击标题打开会话，点击片段定位原始消息。弹窗提供 **联系作者** 入口反馈问题。
- **智能体工具 `session_fts_search`。** 默认只搜当前工作区，不包含当前会话；`scope: "all"` 搜全部工作区。
- **增量更新。** 启动后对比每个会话的持久化 revision，只读取有变化的会话；会话是只追加的，所以只补新事件。运行中的会话新增消息后约 1.5 秒进入索引。

## 索引什么

| 内容 | 是否索引 |
|---|---|
| 你输入的消息 | 是 |
| 助手的回复文本 | 是 |
| 自动注入的上下文（技能目录、运行时上下文、时间戳、工作区说明等） | 否 |
| 推理过程 | 否 |
| 工具调用与结果 | 默认否，`indexToolOutput: true` 时开启 |

## 安装

需要 DeepSeek Harness 0.2.2 或更新版本（运行时自带 `node:sqlite`），并配套带 `uiWorkspace.registerSearchHandler` 的 workspace 客户端（本 fork `0.2.2-rc.1-zzl.1`）。缺少该接口时原生搜索仍可用，插件不会另建入口。已在 0.2.2-rc.5 和 0.3.0-rc.2 上验证，见[兼容性](#兼容性)；语义依赖见分层搜索说明。

从 npm 安装（Desktop 用户把 `web` 换成 `desktop`）：

```bash
dsh plugin --profile web add dsh-session-fts
```

也可以在 DSH 的 **插件 → 添加插件** 中输入 `dsh-session-fts`。

从 GitHub 源码安装：

```bash
dsh plugin --profile web add github:DeeliN221/dsh-session-fts
```

或者从本地目录安装：

1. 克隆本仓库到本地。
2. 在 DSH 中打开 **插件 → 添加插件**，选择本地目录安装并启用。

安装后点击工作区原有 **搜索会话** 放大镜。首次建索引在启动约 3 秒后开始，几十个会话通常不到 1 秒。

可选：内置的 `session-query-sqlite` 索引和本插件互相独立。如果之前在 profile 里打开过内置索引，可以在 `cordis.patch.yml` 里把它改回关闭，避免保存两份索引：

```yaml
- id: session-query-sqlite
  name: "@deepseek-ai/dsh-session-query-sqlite"
  config:
    path: ':memory:'
    openAt: never
```

## 兼容性

- **0.2.x 与 0.3.x 通用。** 路由的访问控制换过一次位置：0.2.x 把判定交给插件（`connection.requestRejection`），0.3.x 删掉了这个方法，改由 Host 在路由上按 `auth` 策略统一裁决。插件在挂载时探测能力，两种契约都能工作，所以同一份代码可以装在两个大版本上。
- **声明范围。** `package.json` 的 `engines.dsh` 是 `>=0.2.2-rc.1 <0.4.0`；0.2.x 的插件中心读 `dsh.compatibility.dshReleases`，那里同时列了 `0.2.2-rc.5` 和 `0.3.0-rc.2`。
- **回归测试。** `npm test` 用假 Context 分别按 0.2.x 和 0.3.x 的路由契约挂载插件，检查 `/session-fts/api/*` 返回的是 JSON 而不是被 Host 吞成空体 400。

## 配置

在 profile 的 `cordis.patch.yml` 中用相同 id 覆盖。覆盖会整段替换 `config`，保留的字段要一起写上。

```yaml
- id: session-fts
  name: 'dsh-session-fts'
  config:
    indexToolOutput: false
    defaultDays: 30
    maxResults: 20
    maxDocChars: 20000
    includeSubagents: true
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `path` | `~/.dsh/session-fts.sqlite` | 索引文件的绝对路径 |
| `indexToolOutput` | `false` | 是否索引工具调用和结果（体积更大、结果更杂） |
| `defaultDays` | `30` | 智能体工具没给日期时搜索的天数，`0` 为全部 |
| `maxResults` | `20` | 每页会话数 |
| `maxDocChars` | `20000` | 每条消息最多索引的字符数 |
| `includeSubagents` | `true` | 默认是否在搜索页面勾选包含子代理会话 |
| `liveDelayMs` | `1500` | 新消息合并写入索引前的等待时间 |
| `startupDelayMs` | `3000` | 启动后多久开始首次建索引 |

修改 `indexToolOutput` 或 `maxDocChars` 后索引会自动重建。

## 智能体工具

`session_fts_search` 的参数：

| 参数 | 说明 |
|---|---|
| `query` | 必填。空格分隔的多个词需要同时出现 |
| `days` | 最近 N 天，`0` 为全部；给了 `from` 时忽略 |
| `from` / `to` | `YYYY-MM-DD`（本地时间，`to` 包含当天）或 ISO 时间 |
| `scope` | `workspace`（默认）或 `all` |
| `roles` | `user` / `assistant` / `tool` 的子集 |
| `sort` | `relevance`（默认）或 `recent` |
| `limit` / `offset` | 分页，`limit` 为 1–50 |

返回纯文本：每个会话的标题、`session_id`、工作区、命中数，以及带角色、`seq` 和时间的片段。

## HTTP 接口

搜索框通过同源路由调用 Host。提供 `connection.admit` 的宿主会先验证来源和凭据，插件再检查请求是否来自仍有效的实例所有者连接。旧版宿主使用 `connection.requestRejection` 校验请求。跨设备搜索始终要求宿主提供仍有效的所有者身份。

| 方法 | 路径 | 说明 |
|---|---|---|
| `POST` | `/session-fts/api/search` | 本机搜索可用 `cwd` 指定工作区，用 `includeSubagents` 包含子代理。语义模型或索引准备中时返回 HTTP 202 和 `{"ok":true,"value":{"pending":"semantic"}}`，客户端在索引可查后重新请求 |
| `POST` | `/session-fts/api/central` | 仅限已登录的实例所有者。按 `query` 和可选的 `from`、`to` 搜索配置中的设备。未启用时返回 403，中央服务不可用时返回 503 |
| `GET` | `/session-fts/api/status` | 索引统计、建索引进度、工作区列表、语义状态 `semantic` 和跨设备入口状态 `crossDevice` |
| `POST` | `/session-fts/api/reindex` | 重新扫描；`{"full": true}` 为清空后重建 |

`/session-fts/api/` 是相对页面地址解析的，所以 Desktop 和反向代理子路径下都能访问。

## 实现

| 文件 | 职责 |
|---|---|
| [`index.js`](index.js) | 插件入口：配置、智能体工具、HTTP 路由 |
| [`host/indexer.js`](host/indexer.js) | 与会话语料对账、增量更新、串行任务队列 |
| [`host/store.js`](host/store.js) | SQLite 表结构、写入事务、查询与按会话分组 |
| [`host/text.js`](host/text.js) | 文本抽取、中日韩分字、查询编译、片段截取 |
| [`client.js`](client.js) | 工作区搜索弹窗、模式切换和会话跳转（React，无构建步骤） |

数据表：`sessions`（每个会话一行，含索引标记）、`events`（每条可搜索消息一行）、`fts`（contentless FTS5 表，rowid 对应 `events.id`）。用户输入的查询词会被包成带引号的 FTS5 短语，`OR`、`NEAR`、`*` 等语法都按普通文字处理。

完整设计（分词方案对比、存储结构、增量对账、查询、接口、性能、安全）见 [docs/DESIGN.md](docs/DESIGN.md)。

## 限制

- 本机搜索中，点击会话标题打开会话，点击命中片段按事件序号 `seq` 定位消息。旧版本 DSH 不支持精确消息定位时会退化为打开会话。打开已归档的会话会自动取消归档。加载旧历史最多翻 40 页、等待 120 秒。超时、目标已删或当前不在聊天视图时，页面会提示原因。
- SQLite 同步调用在专属 worker 执行，Host 不执行查询或索引写入；取消进行中的同步语句会丢弃结果，语句本身结束前仍占用 worker 队列槽。
- 同机多个 DSH 进程可以共享本地磁盘上的同一完整语料索引；必须使用一致的 sourceId 与提取配置。语义刷新通过跨进程租约协调，模型身份冲突明确拒绝。跨设备通过服务接口同步，不能把 SQLite 放到 SMB/NFS 上共享。

### 启用跨设备全文

在同一实例启用 `dsh-session-memory` 并配置中央服务和凭据。两个插件的用户、设备和配置标识须一致。在搜索插件的配置中列出最多 32 台设备，每个设备标识不超过 160 个字符。空映射关闭入口。示例如下。

```yaml
crossDevice:
  devices:
    desktop: ""
    laptop: "https://laptop.example.com/"
```

本机会话在当前窗口打开。带 ↗ 的远端结果在新标签页打开对应会话，目标设备需要登录并启用支持会话链接的任务中心。打开已归档的会话可能会将它恢复到会话列表。远端地址须为不含凭据、查询和片段的 HTTPS 基址。远端地址留空或会话编号不受支持时，结果标为“仅预览”。

<a id="english"></a>
## English

Open the workspace search dialog with the magnifying glass. It defaults to local full-text search over the last 30 days. Local searches support date, workspace and subagent filters. Title search lists the most recently updated sessions first. Full-text and semantic searches also let you filter by author and sort by relevance or time. The local SQLite FTS5 index matches Chinese substrings character by character. It includes user messages and assistant replies, skips injected context and reasoning, and includes tool output only if `indexToolOutput` is enabled. The `session_fts_search` agent tool searches the current workspace by default and stays local.

To install this fork, add the cloned directory under **Plugins → Add plugin** or use `dsh plugin --profile web add github:DeeliN221/dsh-session-fts`. The workspace client must support `uiWorkspace.registerSearchHandler`. Tested on DSH 0.2.2-rc.5 and 0.3.0-rc.2: 0.2.x lets the plugin decide route access (`connection.requestRejection`) while 0.3.x enforces it on the route via `auth`, so the plugin probes the capability and serves both contracts. Report an issue at https://github.com/xuhuaiqu/dsh-session-fts/issues/new.

The first semantic query loads the model and may download missing model files. The dialog searches automatically when the first indexed messages are available and updates results when indexing finishes. Model loading times out after five minutes by default. Set `semantic.loadTimeoutMs` to change the limit. Press Enter to retry after a timeout. Title and full-text search remain available.

[Across devices](#启用跨设备全文) is opt-in. Selecting it sends search terms, up to 32 configured device IDs and date bounds to the session memory service. Results include up to 20 synced messages for the same user and profile. A ↗ opens the remote session in a new tab and may restore it if archived. **Preview only** means the remote address is missing or the session ID is unsupported. Reopening the dialog returns to local full-text search. See the [design notes](docs/DESIGN.md) in Chinese.

## License

The upstream plugin by xuhuaiqu remains under [MIT](LICENSE). [MITNC-1.0](LICENSE-MITNC) applies only to original contributions whose copyright belongs to DeeliN221.

## Unified entry maintenance note — 2026-11-22

Version `0.3.6-zzl.1` uses a shell overlay and a disposable Workspace search provider. There is no `main` page or `sidebar.panellist` registration. The overlay is registered only after `uiWorkspace` is available; it accepts requests only while its React seat is mounted. Closing cancels search requests and status polling, retains explicit filters for reopening, and leaves result navigation independent. Global scope defaults to all workspaces and never captures a stale selected Session. Escape, modal focus containment and focus return use native `dialog`; no document-level key handler or custom focus trap is installed. Search modes, filters, pagination, archived-session confirmation and message navigation remain unchanged.

## Archived hits — 2026-12-11

A search hit in an archived Session is restored silently and then opened directly; the abandoned restore prompt and its bottom notice are gone. A landed hit leaves no bottom notice either: only in-progress loading and failures still surface there.
