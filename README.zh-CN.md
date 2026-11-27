# LitGraph for Antigravity · 文献知识图谱工作台

[English](README.md) · **中文**

基于 [dsh-litgraph](https://github.com/zhengziling0128-svg/litgraph) 移植的 **Google Antigravity** 原生 UI Sidecar 插件：在 Antigravity 面板内直接运行完整的三栏文献知识图谱工作台。

- **中间**：交互式文献星空知识图谱（大领域星系 → 子方向星座 → 论文节点）、AI **洞察**视图（库内研究趋势雷达）与年份**时间轴**。
- **左侧**：文献详情（AI 总结、主要贡献、核心方法、摘要、关键词、easyScholar 期刊指标、支持粘贴截图的 Markdown 笔记、1–5 星评分、标签与 Zotero 集合同步）。
- **右侧**：文献库列表（全文/关键词检索，按最近打开 / 最后修改 / 标题 / 年份 / 入库时间 / 评分排序，簇/标签/星标筛选，批量删除与 BibTeX 导出）。
- **自定义 API Key 后端**：同时支持 **Google Gemini 原生**（`generativelanguage.googleapis.com/v1beta`）与 **OpenAI 兼容**（DeepSeek、OpenAI 及各类中转）接口，用于论文结构化解析、趋势洞察与扫描件多模态视觉 OCR。

## 界面预览

| 星图 · 浅色 | 星图 · 深色 |
| --- | --- |
| ![浅色星图](docs/screenshots/01-star-map-light.png) | ![深色星图](docs/screenshots/02-star-map-dark.png) |

| 详情：已读状态 / 评分 / 期刊指标 | 洞察：库内研究趋势 |
| --- | --- |
| ![详情面板](docs/screenshots/03-detail-read-metrics.png) | ![洞察视图](docs/screenshots/04-insight-light.png) |

## 安装方法（Antigravity）

**环境要求**：
- Google Antigravity（桌面端 / IDE）
- Node.js >= 22

### 1. 克隆到 Antigravity 全局插件目录并安装生产依赖

**Windows (PowerShell)**：
```powershell
git clone https://github.com/zhengziling0128-svg/litgraph-antigravity.git "$env:USERPROFILE\.gemini\config\plugins\litgraph"
cd "$env:USERPROFILE\.gemini\config\plugins\litgraph"
npm install --omit=dev
```

**macOS / Linux**：
```bash
git clone https://github.com/zhengziling0128-svg/litgraph-antigravity.git ~/.gemini/config/plugins/litgraph
cd ~/.gemini/config/plugins/litgraph
npm install --omit=dev
```

### 2. 启用与打开
1. 重启 Antigravity，宿主会自动拉起 `litgraph/workbench` 后台服务。
2. 打开右侧辅助栏，点击 **`+` → LitGraph**（或直接让 Antigravity 发送 `LitGraph` 侧栏胶囊一键打开）。

## 配置模型 API Key

1. 点击 LitGraph 面板右下角的悬浮按钮 **「配置 API Key」**。
2. 选择 **Google Gemini 原生** 或 **OpenAI 兼容 (DeepSeek / 中转)**。
3. 填入 **API 密钥** 后点击 **「获取模型」** 从下拉框选择可用模型，点击 **「测试连接」→「保存」** 即可。
4. 密钥保存在插件目录本地 `llm-config.json`（已加入 `.gitignore`，不会提交）；也支持环境变量 `LITGRAPH_API_KEY`、`GEMINI_API_KEY`、`DEEPSEEK_API_KEY`、`OPENAI_API_KEY`、`LITGRAPH_API_BASE_URL`、`LITGRAPH_LLM_MODEL`。

> **提示**：不填 API Key 也可以正常浏览星图、检索文献、编辑笔记/标签、同步 Zotero 与调用 Windows 本地 OCR。

## 文献库存储路径

- 默认路径：`~/.gemini/antigravity/litgraph`
- **自动复用旧库**：若本机已存在 `~/.dsh/litgraph/library.json`，插件会自动复用 `~/.dsh/litgraph`，无需迁移即可与原 DSH 版共享同一份文献库。
- 也可随时通过环境变量 `LITGRAPH_DATA_ROOT` 自定义路径。

## 从源码构建

```bash
npm install
npm run build
```

## 致谢与协议

- 上游项目：[zhengziling0128-svg/litgraph](https://github.com/zhengziling0128-svg/litgraph)（`0.4.1`）
- 基于 [MIT License](LICENSE) 开源。
