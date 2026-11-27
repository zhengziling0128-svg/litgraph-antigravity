# LitGraph for Antigravity · Literature Knowledge Graph

**English** · [中文](README.zh-CN.md)

A **Google Antigravity** UI Sidecar plugin port of [dsh-litgraph](https://github.com/zhengziling0128-svg/litgraph): a three-column literature knowledge-graph workbench inside Antigravity.

- **Center**: Interactive star-map knowledge graph (galaxies by discipline, constellations by sub-field), AI research-trend **Insight** view, and year **Timeline**.
- **Left**: Paper details (AI summary, contributions, method, abstract, keywords, easyScholar journal metrics, editable Markdown notes with screenshot pasting, 1–5 star ratings, tags, Zotero sync).
- **Right**: Library list (search, sort by recently opened / last modified / title / year / added / rating, cluster/tag/star filters, batch import & delete, BibTeX export).
- **Custom API Key Backend**: Supports both **Google Gemini native** (`generativelanguage.googleapis.com/v1beta`) and **OpenAI-compatible** APIs (DeepSeek, OpenAI, or custom relays) for PDF metadata extraction, insight generation, and multimodal vision OCR.

## Screenshots

| Star map · light | Star map · dark |
| --- | --- |
| ![Light star map](docs/screenshots/01-star-map-light.png) | ![Dark star map](docs/screenshots/02-star-map-dark.png) |

| Details: read state / 5-star rating / journal metrics | Insight: research trends inside the library |
| --- | --- |
| ![Details](docs/screenshots/03-detail-read-metrics.png) | ![Insight](docs/screenshots/04-insight-light.png) |

## Installation (Antigravity)

**Requirements**:
- Google Antigravity (Desktop / IDE)
- Node.js >= 22

### 1. Clone into Antigravity's global plugins folder

**Windows (PowerShell)**:
```powershell
git clone https://github.com/zhengziling0128-svg/litgraph-antigravity.git "$env:USERPROFILE\.gemini\config\plugins\litgraph"
cd "$env:USERPROFILE\.gemini\config\plugins\litgraph"
npm install --omit=dev
```

**macOS / Linux**:
```bash
git clone https://github.com/zhengziling0128-svg/litgraph-antigravity.git ~/.gemini/config/plugins/litgraph
cd ~/.gemini/config/plugins/litgraph
npm install --omit=dev
```

### 2. Activate & Open
1. Restart Antigravity so the `litgraph/workbench` sidecar starts automatically.
2. Open the auxiliary side pane (top-right sidebar toggle) and click **`+` → LitGraph** (or ask Antigravity to open the `LitGraph` sidecar pill).

## API Key Configuration

1. Click the floating **Configure API Key** (`配置 API Key`) button in the bottom-right corner of the LitGraph panel.
2. Choose **Google Gemini Native** or **OpenAI Compatible (DeepSeek / Relay)**.
3. Enter your **API Key** and click **Fetch Models** (`获取模型`) to select an available model from the dropdown, then click **Test Connection** (`测试连接`) → **Save** (`保存`).
4. Keys are stored locally in `llm-config.json` inside the plugin directory (gitignored, file mode `0600`). Environment variables `LITGRAPH_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, `LITGRAPH_API_BASE_URL`, and `LITGRAPH_LLM_MODEL` are also supported.

> **Note**: Browsing the star map, searching, editing notes/tags, Zotero import/sync, and local Windows OCR work even without an API Key.

## Data Storage

- Default library path: `~/.gemini/antigravity/litgraph`
- **Automatic DSH reuse**: If `~/.dsh/litgraph/library.json` already exists on your machine, LitGraph automatically reuses `~/.dsh/litgraph` so your DSH and Antigravity panels share the exact same library.
- Override anytime via `LITGRAPH_DATA_ROOT`.

## Development / Rebuild

```bash
npm install
npm run build
```

## Credits & License

- Adapted for Google Antigravity from [zhengziling0128-svg/litgraph](https://github.com/zhengziling0128-svg/litgraph) (`0.4.1`).
- Licensed under the [MIT License](LICENSE).
