# 弹性看板（考研）

一个本地跑、随时能看到目标的轻量看板：当前阶段大目标、本周核心任务、今日建议、最低线、缓冲状态。
不做强制锁屏，不做连续打卡惩罚，不生成补债清单。

## 用起来

- 电脑：双击 `打开看板.bat`（Edge 应用窗口模式，无地址栏），再双击 `置顶窗口.ps1` 可常驻在最上层，再运行一次取消置顶。
- 手机：部署后打开 `https://<你的用户名>.github.io/<仓库名>/`，浏览器菜单里「添加到主屏幕」即可像 App 一样用。
- 完整看板：浏览器直接打开 `index.html`（同一份数据）。

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库，把本目录推上去（默认分支 `main`）。
2. 仓库 Settings → Pages → Build and deployment → Source 选 **GitHub Actions**。
3. 之后每次 push 会自动部署；手机刷新即可拿到新版本。
4. 页面右上角检测到新版本时会提示刷新（`version.json` 与 `index.html` 里的 `APP_VERSION` 需一起改）。

```bash
git init
git add .
git commit -m "feat: 弹性看板"
git branch -M main
git remote add origin https://github.com/<用户名>/<仓库名>.git
git push -u origin main
```

## 手机 ↔ 电脑同数据（可选）

数据默认只存在浏览器的 localStorage 里，换设备不同步。要同步就开一个私有 Gist：

1. GitHub → Settings → Developer settings → Personal access tokens → 生成一个只有 `gist` 权限的 token。
2. 新建一个私有 Gist，文件名 `kb-data.json`，内容随便写 `{}`，记下链接末尾的 Gist ID。
3. 在看板「设置 → 云同步」填 Token 和 Gist ID，保存。之后每次改动会自动上传；换设备打开页面会自动拉取云端数据。

token 只存在你自己的浏览器 localStorage 里，不会进仓库。

## memory.md 对接

设置页有三个出口，都能给 `dsh-user-memory` / `dsh-memory` / 大肥鱼 用：

- **复制 memory.md**：直接粘贴进 DSH 对话。
- **下载 md**：得到 `memory.md` 和 `profile.md`。
- **绑定文件夹并自动写入**：选一个目录（比如 DSH 读取的 memory 目录），之后每次改动自动写 `memory.md` / `profile.md`。需要 Chrome / Edge，且每次打开页面点一次即可生效。

导出内容结构固定：画像 → 当前阶段 → 本周 → 今日 → 近 14 天错因 → 最低线执行情况。

## AI 助手

「助手」页有两种用法：

1. **内置对话**：设置页填一个 OpenAI 兼容接口（默认 `https://api.deepseek.com/v1` + `deepseek-chat`），Key 只存本机浏览器。聊天时自动带上你的画像、阶段目标、本周任务、近 7 天时长、错因分布、最低线执行情况。
2. **复制上下文给 dsh**：不填 Key 也能用。一键把同样一份上下文复制出来，粘给 dsh / dsh-memory / 大肥鱼，聊完再回来改计划。

它能做三类事：

- **分析**：这周做了多久、错因集中在哪、最低线触发几次，只陈述数据。
- **建议**：给到材料 + 数量 + 时间盒 + 验收标准的具体动作。
- **改计划**：回答末尾可以带一段 `json` 改动块（加任务 / 改某天类型 / 改今日模式 / 改最低线），页面会渲染成一张「应用这 N 项改动」的卡，**你点才生效**，不会自动改你的计划。

系统提示里写死了原则：不催补债、不做打卡惩罚、状态差只给 20—30 分钟的最小动作。

## 提醒

设置页可以开每日提醒（默认 20:30）：只在这天完全没记录、也没标休息时提一句，并给出最低线。周日会换成「花 10 分钟排下周」。页面开着才生效，纯本地，没有服务器。

## 每天怎么用

- 平时打开就看四样：阶段目标、本周核心、今日建议、最低线。
- 状态变化点一下顶部「正常日 / 轻量日 / 最低线 / 纯休息 / 临时全押」，只改显示与记录。
- 做完一段点底栏计时（独立做题 / 看课），结束自动记一笔。
- 卡住就「记错题」：四类错因 + 已写到哪一步 + 卡点 + 是否独立重做。
- 断档两天以上会出现一张重启卡，只给一个 20—30 分钟的小任务。
- 周日晚上进「计划」页，花十分钟点格子排下周。

## 数据结构

数据在浏览器 localStorage 的 `kb.state.v1` 里，也可以从设置页导出 JSON。顶层字段：

| 字段 | 内容 |
| --- | --- |
| `config` | 画像、最低线、主题、memory 开关 |
| `stages` | 阶段大目标（本学期末 / 寒假 / 下学期 / 暑假 / 大四上） |
| `alwaysOn` | 408 与英语的常驻任务 |
| `weeks` | 每周每天的类型（core/light/buffer/rest/sick）与主题 |
| `tasks` | 任务四要素：material + quantity + timebox + acceptance |
| `days` | 每天的模式、最低线完成、备注 |
| `sessions` | 计时记录（solo / study） |
| `mistakes` | 错题（计算失误 / 概念不清 / 方法不当 / 审题偏差） |

## 目录

```
index.html            看板
assets/style.css      样式
js/seed.js            阶段目标与示例周
js/store.js           数据层
js/memory.js          memory.md 导出
js/sync.js            Gist 同步
js/ai.js              AI 助手（上下文、对话、计划改动）
js/remind.js          每日提醒
js/app.js             界面与交互
tools/KbWin.cs        置顶用的 Win32 封装
打开看板.bat           启动
置顶窗口.ps1           置顶 / 取消置顶
```
