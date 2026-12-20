# Titan 分支维护指南（Agent）

本分支 `titan` 把 Polestar 移植到 **魔兽世界：时光服 / Titan Reforged** 客户端。
目标客户端目录是 `_classic_titan_`，当前 `WTF/Config.wtf` 的
`lastAddonVersion` 为 `38002`；客户端使用 WLK 引擎（`WOW_PROJECT_WRATH_CLASSIC`），
并混有一部分现代接口，所以本分支的接口版本和 API 兼容层必须保持。

本分支只做**客户端接口与 API 兼容**。攻略、地图、导航、NPC 与任务数据仍来自
Forever（新区域、新任务、改动过的旧世界），不保证符合时光服内容；不要把
Forever 数据改成“时光服内容”，除非任务明确要求。

## 什么时候读

- 在 `titan` 分支改 `addon/`、合并官方更新、解决冲突、提交或发布前。
- 收到时光服 3.80.2 客户端报错时。
- 发现 `addon/Polestar*/*.toc` 的 `## Interface` 不是 `38002` 时。

## 分支与上游

| 引用 | 作用 |
|---|---|
| `next` | 官方主线（`fitzforge/polestar` 默认分支）；保持官方内容，不提交 titan 改动。 |
| `titan` | 本分支。初始基线 `next@b28d963952`（2026-12-20）。 |
| `origin` | fork：`https://github.com/YJ2CS/polestar-titan.git`。 |
| `upstream` | 官方只读上游（首次同步前添加）：`https://github.com/fitzforge/polestar.git`。 |

官方 `main` 是最近一次发布（release）所在分支；`next` 才是日常开发主线。
常规同步用 `upstream/next`；只有用户明确指定对齐已发布版本时才用 `upstream/main`。

首次添加官方上游（如尚未存在）：

```sh
git remote add upstream https://github.com/fitzforge/polestar.git
git fetch upstream
```

约束：

- 不推送到 `upstream`；不推送到官方 `next`/`main`；不 force push；不改写已共享历史。
- 不把 `titan` 合并回 `next`。
- 用 `merge` 而不是 `rebase` 引入官方更新，保留上游提交图，方便继续合并。

## 同步官方主线

1. **确认干净现场**：`git status --porcelain` 应为空且当前在 `titan`。用户未提交的改动不要 stash/丢弃；停下来报告。
2. **获取并合并**：

   ```sh
   git fetch upstream
   git switch titan
   git merge upstream/next --no-edit
   ```

   （若用户明确要求官方发布版，改用 `upstream/main`。）
3. **处理冲突**：按下面「冲突裁决」；逐个 `git add -- <path>` 后 `git commit --no-edit`。保留 merge commit，不 squash。
4. **审计 titan 补丁**：

   ```sh
   git diff --name-only upstream/next...HEAD -- addon
   ```

   输出应只包含下面「titan 补丁清单」中的 37 个文件（26 个 TOC + 10 个 Lua + 1 个 `Polestar_Nav/PACK.json`；上游新增插件后数量相应增加）；出现别的 `addon/` 文件先查清原因。`addon/` 之外还带有 `docs/TITAN.md`、`AGENTS.md` 与 `docs/README.md` 的入口、`tests/titan-compat.test.js`，以及 `rust/crates/forge-guide/tests/guide/compile_pack.rs` 的接口断言。
5. **运行验证**（见「验证」）。全绿后才算同步完成。

### 冲突裁决

- **`addon/Polestar*/*.toc` 的 `## Interface:`**：保留 `## Interface: 38002`。若怀疑客户端版本变了，先读目标客户端 `WTF/Config.wtf` 的 `lastAddonVersion` 再改，并同步本文档。
- **`Core/Init.lua`、`Core/Data.lua`、`Core/Guides.lua`、`Theme/SkinApi.lua`、`UI/Report.lua`、`Polestar_Options/UI/Presets.lua`**：保留上游逻辑，并在新代码上保留/重新接入 `ns.GetAddOnMetadata` 封装与调用。不要把整文件切到 `--ours`/`--theirs`。
- **官方又直接调用 `C_AddOns.GetAddOnMetadata` 时**：改为 `ns.GetAddOnMetadata(...)`（`Init.lua` 中定义），覆盖 `Version`、`Author`、`X-Website`、`X-Polestar-*` 等字段。
- **`Theme/Theme.lua` 的 `Theme.OwnFont`**：`CreateFont` 返回对象没有 `CopyFontObject` 时保留回退到 `region:GetFont()` + `SetFont` 的分支。
- **`Polestar_Skins/Layouts/Atlas/Atlas.lua` 的 `stepHeader`**：`person.Name.CanWordWrap` 可能不存在，保留存在性判断后的默认值。
- **`Quests/QuestLevels.lua`、`Quests/QuestGuides.lua` 的 `relayout`**：`GetTextHeight` 可能不存在，保留 `obj.GetTextHeight and obj:GetTextHeight()` 否则 0。
- **`Polestar_Nav/PACK.json` 的 `loaders`**：3 个 Nav TOC 的 loader hash 必须与 38002 TOC 一致（`forge nav check` 的规则：过滤 TOC 中 `Title`/`Notes`/`Version` 及本地化显示行，按 `\n` 拼回后 SHA-256）。上游合并带来新的 `PACK.json` 后如 `tests/titan-compat.test.js` 报 hash 不符，只重算 `loaders` 下这三个 TOC 项，不要改地图文件哈希。
- **`Polestar_Arcade`**：独立子模块（`Polestar-Guides/polestar-arcade`），不在 titan 补丁内；保留上游子模块指针，不要为了改 Interface 去改子模块提交。

## titan 补丁清单

| 文件 | 内容 |
|---|---|
| `addon/Polestar*/<name>.toc`（26 个） | `## Interface: 38002`；含 `Polestar_Diagnostics`、`Polestar_Recorder`、`Polestar_Skin_Example` 与语言包；`Polestar_Arcade` 子模块除外。 |
| `addon/Polestar_Nav/PACK.json` | `loaders` 下 3 个 Nav TOC 的 loader hash 跟随 38002 TOC 重算（不是地图内容变更）。 |
| `rust/crates/forge-guide/tests/guide/compile_pack.rs` | 读取仓库 `Polestar.toc` 的接口断言改为 `38002`，与生成器读取 core interface 的行为一致。 |
| `addon/Polestar/Core/Init.lua` | 新增 `ns.GetAddOnMetadata(name, field)`：对 `C_AddOns.GetAddOnMetadata` 做 `pcall`，失败再试全局 `GetAddOnMetadata`，两者失败返回 `nil`；`ns.version`、`DocsURL`、`ownAddon` 改走它。 |
| `addon/Polestar/Core/Data.lua` | `versionOf` 改走 `ns.GetAddOnMetadata`。 |
| `addon/Polestar/Core/Guides.lua` | `RegisterPack` 读 `X-Polestar-Needs`、`meta()`、`ScanInstalled` 改走安全的 metadata 读取，不再要求 `C_AddOns.GetAddOnMetadata` 存在。 |
| `addon/Polestar/Theme/SkinApi.lua` | 皮肤/布局扫描读 `X-Polestar-*` 改走 `ns.GetAddOnMetadata`。 |
| `addon/Polestar/UI/Report.lua` | 报告窗口列出其他插件版本时走安全读取。 |
| `addon/Polestar_Options/UI/Presets.lua` | 布局预设作者读取走安全读取。 |
| `addon/Polestar/Theme/Theme.lua` | `Theme.OwnFont` 对 `font.CopyFontObject` 做存在性判断，缺失时回退到 `SetFont`。 |
| `addon/Polestar_Skins/Layouts/Atlas/Atlas.lua` | `stepHeader` 对 `CanWordWrap` 做存在性判断。 |
| `addon/Polestar/Quests/QuestLevels.lua`、`addon/Polestar/Quests/QuestGuides.lua` | `relayout` 的 `GetTextHeight` 调用加存在性保护。 |

未包含在 Git 中的本地数据插件：`addon/Polestar_QuestDB`、`addon/Polestar_Codex`、`addon/Polestar_Travel` 被 `.gitignore` 忽略；如果在本机用 `forge data ...` 重新生成，检查生成的 `.toc` 是否还是 `## Interface: 16001`（上游生成器仍硬编码 16001），改为 `38002` 后再复制到客户端。`forge guide compile` 读取 `addon/Polestar/Polestar.toc` 的 Interface，因此已提交的 `Polestar_Guides*` 与语言 `Texts.lua` 会跟着输出 `38002`；运行任何生成器后仍应执行下面的 Interface 检查。

## 验证

每次合并或修改后运行（缺少 `data/forever` 时部分测试会 skip，属正常）：

```sh
# 1. 所有已跟踪插件 TOC 必须仍是 38002（也由 tests/titan-compat.test.js 检查）
grep -H '^## Interface:' addon/Polestar*/*.toc | grep -v '/Polestar_Arcade/' | grep -v ':## Interface: 38002$'

# 2. 3.80.2 兼容回归测试 + 改动区域测试
node --test tests/titan-compat.test.js
node --test tests/ui-report.test.js tests/quest-guides.test.js tests/layout-atlas.test.js tests/theme-font-loading-screen.test.js tests/options-order-row.test.js

# 3. 全量 Lua 语法检查（有 luajit 时）
find addon -name '*.lua' -print0 | xargs -0 -n1 luajit -bl > /dev/null
```

- 不要声称未运行过的检查通过。`data/forever` 不存在时，官方 `npm test` 中需要参考数据的用例会 skip，按仓库 `tests/README.md` 说明汇报。
- 任何冲突解决、Interface 变更或新增安全读取后都要重跑第 1、2 步。

### 游戏内冒烟（人工/Agent 仅能部分自动化）

在 `_classic_titan_` 客户端内验证（当前没做游戏内实测时，在交付中写明未测）：

1. 完全退出客户端后同步 `addon/Polestar*` 到 `_classic_titan_/Interface/AddOns`（`Polestar_Arcade` 可跳过；如使用本地数据插件，也复制带 38002 的 `Polestar_QuestDB`/`Polestar_Codex`）。
2. 启动后在插件列表确认 Polestar 已启用；进入角色后 `/reload` 看聊天框无 Lua 报错。
3. 打开 `/polestar` 主窗口、指南窗口、设置（加载 `Polestar_Options`）、选择 Atlas 皮肤（加载 `Polestar_Skins`）、报告窗口；接受/交任务对话（`QuestLevels`/`QuestGuides`）。
4. 出现新报错时记录完整 `AddOns/Polestar...:行号`，按 3.80.2 兼容点补存在性保护后重复步骤。
