import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_OPENAI_BASE = 'https://api.deepseek.com/v1';
const DEFAULT_OPENAI_MODEL = 'deepseek-chat';
const DEFAULT_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const MAX_ATTACHMENTS = 64;

function getConfigPath() {
  const custom = process.env.LITGRAPH_AG_LLM_CONFIG;
  if (typeof custom === 'string' && custom.trim() !== '') return path.resolve(custom.trim());
  return path.join(PLUGIN_ROOT, 'llm-config.json');
}

function maskKey(key) {
  const s = String(key || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '****';
  return s.slice(0, 4) + '...' + s.slice(-4);
}

function normalizeProviderType(val) {
  return val === 'gemini' ? 'gemini' : 'openai';
}

function loadRawConfig() {
  const p = getConfigPath();
  let fileCfg = {};
  try {
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fileCfg = parsed;
    }
  } catch {}

  const envType = normalizeProviderType(fileCfg.providerType || (process.env.GEMINI_API_KEY && !process.env.DEEPSEEK_API_KEY && !process.env.OPENAI_API_KEY ? 'gemini' : 'openai'));
  const envKey = process.env.LITGRAPH_API_KEY || (envType === 'gemini' ? process.env.GEMINI_API_KEY : (process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY)) || '';
  const providerType = normalizeProviderType(fileCfg.providerType ?? envType);
  const defaultBase = providerType === 'gemini' ? DEFAULT_GEMINI_BASE : DEFAULT_OPENAI_BASE;
  const defaultModel = providerType === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL;

  return {
    providerType,
    baseUrl: String(fileCfg.baseUrl || process.env.LITGRAPH_API_BASE_URL || defaultBase).trim().replace(/\/+$/, ''),
    model: String(fileCfg.model || process.env.LITGRAPH_LLM_MODEL || defaultModel).trim(),
    apiKey: String(fileCfg.apiKey || envKey || '').trim(),
  };
}

export function createApiKeyHostServices() {
  let cfg = loadRawConfig();
  let revision = 1;
  const attachmentStore = new Map();

  const rememberImage = (data, mediaType) => {
    const id = randomUUID();
    if (attachmentStore.size >= MAX_ATTACHMENTS) {
      const oldest = attachmentStore.keys().next().value;
      if (oldest) attachmentStore.delete(oldest);
    }
    attachmentStore.set(id, {
      data: Buffer.isBuffer(data) ? data : Buffer.from(data),
      mediaType: mediaType || 'image/png',
    });
    return { __litgraphImgId: id };
  };

  const resolveAttachment = (ref) => {
    if (!ref || typeof ref !== 'object') return null;
    if (typeof ref.__litgraphImgId === 'string') return attachmentStore.get(ref.__litgraphImgId) || null;
    if (ref.data) return { data: Buffer.from(ref.data), mediaType: ref.mediaType || 'image/png' };
    return null;
  };

  const getPublicConfig = () => ({
    providerType: cfg.providerType,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    configured: Boolean(cfg.apiKey),
    apiKeyMasked: maskKey(cfg.apiKey),
  });

  const saveConfig = (patch = {}) => {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new Error('invalid config payload');
    }
    const nextType = normalizeProviderType(patch.providerType ?? cfg.providerType);
    const defaultBase = nextType === 'gemini' ? DEFAULT_GEMINI_BASE : DEFAULT_OPENAI_BASE;
    const defaultModel = nextType === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL;

    const rawBase = typeof patch.baseUrl === 'string' ? patch.baseUrl.trim() : '';
    const nextBase = (rawBase || (nextType === cfg.providerType ? cfg.baseUrl : '') || defaultBase).replace(/\/+$/, '');
    const rawModel = typeof patch.model === 'string' ? patch.model.trim() : '';
    const nextModel = rawModel || (nextType === cfg.providerType ? cfg.model : '') || defaultModel;

    let nextKey = cfg.apiKey;
    if (patch.clearKey === true) {
      nextKey = '';
    } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim() !== '') {
      nextKey = patch.apiKey.trim();
    }

    cfg = {
      providerType: nextType,
      baseUrl: nextBase,
      model: nextModel,
      apiKey: nextKey,
    };
    revision += 1;

    const p = getConfigPath();
    fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 });
    fs.writeFileSync(p, JSON.stringify(cfg, null, 2), { encoding: 'utf8', mode: 0o600 });
    return getPublicConfig();
  };

  const makeFailureChunk = (code, message) => ({
    type: 'finish',
    reason: { kind: 'error', failure: { code, message } },
  });

  const mapHttpErrorCode = (status) => {
    if (status === 401 || status === 403) return 'UNAUTHORIZED';
    if (status === 429) return 'RATE_LIMIT';
    if (status >= 500) return 'SERVER';
    return 'LLM_ERROR';
  };

  const callOpenAi = async (options, signal) => {
    const messages = [];
    if (typeof options.system === 'string' && options.system.trim() !== '') {
      messages.push({ role: 'system', content: options.system });
    }
    for (const msg of Array.isArray(options.messages) ? options.messages : []) {
      const blocks = Array.isArray(msg.content) ? msg.content : [{ type: 'text', text: String(msg.content ?? '') }];
      const parts = [];
      let allText = true;
      for (const blk of blocks) {
        if (blk && blk.type === 'text') {
          parts.push({ type: 'text', text: String(blk.text ?? '') });
        } else if (blk && blk.type === 'image') {
          const img = resolveAttachment(blk.attachment);
          if (img) {
            allText = false;
            parts.push({
              type: 'image_url',
              image_url: { url: `data:${img.mediaType};base64,${img.data.toString('base64')}` },
            });
          }
        }
      }
      if (allText) {
        messages.push({ role: msg.role || 'user', content: parts.map((p) => p.text).join('\n') });
      } else {
        messages.push({ role: msg.role || 'user', content: parts });
      }
    }

    const endpoint = `${cfg.baseUrl}/chat/completions`;
    const body = {
      model: options.model || cfg.model,
      messages,
      temperature: typeof options.temperature === 'number' ? options.temperature : 0,
      max_tokens: typeof options.maxTokens === 'number' ? options.maxTokens : 2400,
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errText = (await res.text().catch(() => '')).trim().slice(0, 300);
      return { ok: false, code: mapHttpErrorCode(res.status), message: `HTTP ${res.status}: ${errText || res.statusText}` };
    }

    const data = await res.json();
    const choice = data?.choices?.[0];
    const msgContent = choice?.message?.content;
    const text = Array.isArray(msgContent)
      ? msgContent.map((x) => (typeof x?.text === 'string' ? x.text : '')).join('')
      : String(msgContent ?? '');
    const usage = data?.usage
      ? { inputTokens: data.usage.prompt_tokens, outputTokens: data.usage.completion_tokens }
      : null;
    const truncated = choice?.finish_reason === 'length';
    return { ok: true, text, usage, truncated };
  };

  const callGemini = async (options, signal) => {
    const contents = [];
    for (const msg of Array.isArray(options.messages) ? options.messages : []) {
      const blocks = Array.isArray(msg.content) ? msg.content : [{ type: 'text', text: String(msg.content ?? '') }];
      const parts = [];
      for (const blk of blocks) {
        if (blk && blk.type === 'text') {
          parts.push({ text: String(blk.text ?? '') });
        } else if (blk && blk.type === 'image') {
          const img = resolveAttachment(blk.attachment);
          if (img) {
            parts.push({
              inlineData: {
                mimeType: img.mediaType,
                data: img.data.toString('base64'),
              },
            });
          }
        }
      }
      contents.push({ role: msg.role === 'assistant' ? 'model' : 'user', parts });
    }

    const modelName = String(options.model || cfg.model || DEFAULT_GEMINI_MODEL).replace(/^models\//, '');
    const endpoint = `${cfg.baseUrl}/models/${encodeURIComponent(modelName)}:generateContent`;
    const omitTemperature = /^gemini-(?:3\.[5-9]|[4-9]\.)/i.test(modelName);
    const generationConfig = {
      maxOutputTokens: typeof options.maxTokens === 'number' ? options.maxTokens : 2400,
    };
    if (!omitTemperature) {
      generationConfig.temperature = typeof options.temperature === 'number' ? options.temperature : 0;
    }
    const body = {
      contents,
      generationConfig,
    };
    if (typeof options.system === 'string' && options.system.trim() !== '') {
      body.systemInstruction = { parts: [{ text: options.system }] };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': cfg.apiKey,
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errText = (await res.text().catch(() => '')).trim().slice(0, 300);
      return { ok: false, code: mapHttpErrorCode(res.status), message: `HTTP ${res.status}: ${errText || res.statusText}` };
    }

    const data = await res.json();
    const cand = data?.candidates?.[0];
    const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
    const usage = data?.usageMetadata
      ? {
          inputTokens: data.usageMetadata.promptTokenCount,
          outputTokens: data.usageMetadata.candidatesTokenCount,
        }
      : null;
    const truncated = cand?.finishReason === 'MAX_TOKENS';
    return { ok: true, text, usage, truncated };
  };

  const attachments = {
    async saveImages(inputs) {
      return (Array.isArray(inputs) ? inputs : []).map((inp) => rememberImage(inp.data, inp.mediaType));
    },
  };

  const agentDefaultModel = {
    currentSelection() {
      return { provider: `ag-api-${revision}`, model: cfg.model };
    },
  };

  const llm = {
    async listProviders() {
      return [`ag-api-${revision}`];
    },
    async listModels() {
      return [cfg.model];
    },
    async prepareCall(baseConfig = {}, outerSignal, configure) {
      let merged = { ...baseConfig, model: cfg.model || baseConfig.model };
      if (typeof configure === 'function') {
        try {
          const updated = configure({}, { id: merged.model });
          if (updated && typeof updated === 'object') merged = { ...merged, ...updated };
        } catch {}
      }
      return {
        config: merged,
        async *stream(options = {}) {
          if (!cfg.apiKey) {
            yield makeFailureChunk('MISSING_CREDENTIAL', '未配置 API Key，请点击右下角「API 设置」填写后再解析。');
            return;
          }
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(new Error('timeout')), 120_000);
          const onOuterAbort = () => controller.abort(outerSignal?.reason);
          if (outerSignal) {
            if (outerSignal.aborted) controller.abort(outerSignal.reason);
            else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
          }
          try {
            const callOpts = { ...merged, ...options };
            const res = cfg.providerType === 'gemini'
              ? await callGemini(callOpts, controller.signal)
              : await callOpenAi(callOpts, controller.signal);

            if (!res.ok) {
              yield makeFailureChunk(res.code, res.message);
              return;
            }
            if (res.text) yield { type: 'text-delta', text: res.text };
            if (res.usage) yield { type: 'usage', ...res.usage };
            yield { type: 'finish', reason: { kind: res.truncated ? 'max-tokens' : 'stop' } };
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const code = /abort|timeout/i.test(msg) ? 'TIMEOUT' : 'TRANSPORT';
            yield makeFailureChunk(code, msg);
          } finally {
            clearTimeout(timer);
            outerSignal?.removeEventListener?.('abort', onOuterAbort);
          }
        },
      };
    },
  };

  const testConnection = async () => {
    if (!cfg.apiKey) {
      return { ok: false, model: cfg.model, error: '未填写 API Key' };
    }
    const started = Date.now();
    try {
      const prepared = await llm.prepareCall({ model: cfg.model, maxTokens: 16, temperature: 0 });
      let text = '';
      let failure = null;
      for await (const chunk of prepared.stream({
        messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with OK.' }] }],
      })) {
        if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text;
        else if (chunk.type === 'finish' && chunk.reason?.kind === 'error') failure = chunk.reason.failure;
      }
      if (failure) {
        return { ok: false, model: cfg.model, latencyMs: Date.now() - started, error: failure.message || failure.code };
      }
      return { ok: true, model: cfg.model, latencyMs: Date.now() - started, sample: text.trim().slice(0, 60) };
    } catch (err) {
      return { ok: false, model: cfg.model, latencyMs: Date.now() - started, error: err instanceof Error ? err.message : String(err) };
    }
  };

  const fetchRemoteModels = async (override = {}) => {
    const providerType = normalizeProviderType(override?.providerType ?? cfg.providerType);
    const defaultBase = providerType === 'gemini' ? DEFAULT_GEMINI_BASE : DEFAULT_OPENAI_BASE;
    const rawBase = typeof override?.baseUrl === 'string' ? override.baseUrl.trim() : '';
    const baseUrl = (rawBase || (providerType === cfg.providerType ? cfg.baseUrl : '') || defaultBase).replace(/\/+$/, '');
    const apiKey = (typeof override?.apiKey === 'string' && override.apiKey.trim()) ? override.apiKey.trim() : cfg.apiKey;

    if (!apiKey) {
      return { ok: false, models: [], error: '请先输入 API Key' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('timeout')), 15_000);
    try {
      const seen = new Set();
      const models = [];
      if (providerType === 'gemini') {
        const res = await fetch(`${baseUrl}/models?pageSize=200`, {
          method: 'GET',
          headers: { 'x-goog-api-key': apiKey },
          signal: controller.signal,
        });
        if (!res.ok) {
          const errText = (await res.text().catch(() => '')).trim().slice(0, 300);
          return { ok: false, models: [], error: `HTTP ${res.status}: ${errText || res.statusText}` };
        }
        const data = await res.json();
        const list = Array.isArray(data?.models) ? data.models : [];
        for (const m of list) {
          if (Array.isArray(m?.supportedGenerationMethods) && !m.supportedGenerationMethods.includes('generateContent')) {
            continue;
          }
          const id = String(m?.name || '').replace(/^models\//, '').trim();
          if (!id || seen.has(id)) continue;
          seen.add(id);
          models.push({ id, displayName: String(m?.displayName || '').trim() });
        }
        models.sort((a, b) => {
          const ag = a.id.startsWith('gemini-') ? 0 : 1;
          const bg = b.id.startsWith('gemini-') ? 0 : 1;
          return ag !== bg ? ag - bg : a.id.localeCompare(b.id);
        });
      } else {
        const res = await fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: { authorization: `Bearer ${apiKey}` },
          signal: controller.signal,
        });
        if (!res.ok) {
          const errText = (await res.text().catch(() => '')).trim().slice(0, 300);
          return { ok: false, models: [], error: `HTTP ${res.status}: ${errText || res.statusText}` };
        }
        const data = await res.json();
        const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data?.models) ? data.models : []);
        for (const m of list) {
          const id = String(m?.id || m?.name || '').trim();
          if (!id || seen.has(id)) continue;
          seen.add(id);
          models.push({ id, displayName: '' });
        }
        models.sort((a, b) => a.id.localeCompare(b.id));
      }
      return { ok: true, models };
    } catch (err) {
      return { ok: false, models: [], error: err instanceof Error ? err.message : String(err) };
    } finally {
      clearTimeout(timer);
    }
  };

  return { llm, attachments, agentDefaultModel, getPublicConfig, saveConfig, testConnection, fetchRemoteModels };
}
