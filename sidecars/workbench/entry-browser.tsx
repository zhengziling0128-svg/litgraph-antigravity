import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { Workbench } from '../../src/client/Workbench';
import { ensureStyles } from '../../src/client/styles';
import { initTheme } from '../../src/client/theme';

interface LlmPublicConfig {
  providerType: 'openai' | 'gemini';
  baseUrl: string;
  model: string;
  configured: boolean;
  apiKeyMasked: string;
}

const PRESETS: Record<'openai' | 'gemini', { baseUrl: string; model: string }> = {
  openai: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' },
};

function ApiSettingsOverlay() {
  const [open, setOpen] = React.useState(false);
  const backdropDownRef = React.useRef(false);
  const [cfg, setCfg] = React.useState<LlmPublicConfig | null>(null);
  const [providerType, setProviderType] = React.useState<'openai' | 'gemini'>('openai');
  const [baseUrl, setBaseUrl] = React.useState(PRESETS.openai.baseUrl);
  const [model, setModel] = React.useState(PRESETS.openai.model);
  const [apiKey, setApiKey] = React.useState('');
  const [models, setModels] = React.useState<Array<{ id: string; displayName?: string }>>([]);
  const [fetchingModels, setFetchingModels] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const loadConfig = React.useCallback(async () => {
    try {
      const res = await fetch('/api/litgraph/ag-llm-config');
      if (!res.ok) return;
      const data = (await res.json()) as LlmPublicConfig;
      setCfg(data);
      setProviderType(data.providerType);
      setBaseUrl(data.baseUrl);
      setModel(data.model);
    } catch {}
  }, []);

  React.useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const onSwitchType = (next: 'openai' | 'gemini') => {
    setProviderType(next);
    setBaseUrl(PRESETS[next].baseUrl);
    setModel(PRESETS[next].model);
    setModels([]);
    setMsg(null);
  };

  const parseJsonResponse = async (res: Response) => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      if (res.status === 404) {
        throw new Error('接口未加载（请刷新面板或重启 Antigravity）');
      }
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 120) || res.statusText}`);
    }
  };

  const onFetchModels = async () => {
    setFetchingModels(true);
    setMsg(null);
    try {
      const res = await fetch('/api/litgraph/ag-llm-models', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providerType, baseUrl, apiKey }),
      });
      const data = await parseJsonResponse(res);
      if (data.ok && Array.isArray(data.models) && data.models.length > 0) {
        setModels(data.models);
        setMsg({ ok: true, text: `已获取 ${data.models.length} 个模型，请在下方选择` });
      } else if (data.ok) {
        setModels([]);
        setMsg({ ok: false, text: '未返回可用模型' });
      } else {
        setMsg({ ok: false, text: data.error || '获取模型失败' });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setFetchingModels(false);
    }
  };

  const onSave = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/litgraph/ag-llm-config', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providerType, baseUrl, model, apiKey }),
      });
      const data = await parseJsonResponse(res);
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setCfg(data);
      setApiKey('');
      setMsg({ ok: true, text: data.configured ? `已保存（Key: ${data.apiKeyMasked}）` : '已保存（未填 Key）' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  };

  const onTest = async () => {
    setTesting(true);
    setMsg(null);
    try {
      if (apiKey.trim()) await onSave();
      const res = await fetch('/api/litgraph/ag-llm-test', { method: 'POST' });
      const data = await parseJsonResponse(res);
      if (data.ok) {
        setMsg({ ok: true, text: `连通正常 (${data.latencyMs}ms · ${data.model})` });
      } else {
        setMsg({ ok: false, text: data.error || '连接失败' });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); setMsg(null); void loadConfig(); }}
        title="配置论文解析与 OCR 所用的 API Key"
        style={{
          position: 'fixed',
          right: '14px',
          bottom: '12px',
          zIndex: 9998,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 11px',
          borderRadius: '999px',
          fontSize: '12px',
          fontWeight: 500,
          cursor: 'pointer',
          background: 'var(--lg-panel, rgba(28, 30, 38, 0.92))',
          color: 'var(--lg-text, #e4e4e7)',
          border: '1px solid var(--lg-border, rgba(148, 163, 184, 0.28))',
          boxShadow: '0 2px 10px rgba(0,0,0,0.22)',
        }}
      >
        <span style={{
          width: '7px',
          height: '7px',
          borderRadius: '50%',
          background: cfg?.configured ? '#22c55e' : '#f59e0b',
        }} />
        <span>{cfg?.configured ? `API: ${cfg.model}` : '配置 API Key'}</span>
      </button>

      {open && (
        <div
          onMouseDown={(e) => { backdropDownRef.current = e.target === e.currentTarget; }}
          onClick={(e) => {
            if (backdropDownRef.current && e.target === e.currentTarget) setOpen(false);
            backdropDownRef.current = false;
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(420px, 100%)',
              background: 'var(--lg-panel, #181a20)',
              color: 'var(--lg-text, #f4f4f5)',
              border: '1px solid var(--lg-border, rgba(148,163,184,0.25))',
              borderRadius: '12px',
              padding: '18px',
              boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
              fontSize: '13px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '14px' }}>LitGraph 模型 API 设置</strong>
              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '16px' }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => onSwitchType('openai')}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  border: '1px solid var(--lg-border, rgba(148,163,184,0.25))',
                  background: providerType === 'openai' ? 'var(--lg-accent, #3b82f6)' : 'transparent',
                  color: providerType === 'openai' ? '#fff' : 'inherit',
                }}
              >
                OpenAI 兼容 (DeepSeek / 中转)
              </button>
              <button
                type="button"
                onClick={() => onSwitchType('gemini')}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  border: '1px solid var(--lg-border, rgba(148,163,184,0.25))',
                  background: providerType === 'gemini' ? 'var(--lg-accent, #3b82f6)' : 'transparent',
                  color: providerType === 'gemini' ? '#fff' : 'inherit',
                }}
              >
                Google Gemini 原生
              </button>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span>Base URL</span>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                style={{
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--lg-border, rgba(148,163,184,0.3))',
                  background: 'transparent',
                  color: 'inherit',
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Model</span>
                <button
                  type="button"
                  disabled={fetchingModels || saving || testing}
                  onClick={() => void onFetchModels()}
                  style={{
                    padding: '2px 8px',
                    borderRadius: '5px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    border: '1px solid var(--lg-border, rgba(148,163,184,0.3))',
                    background: 'transparent',
                    color: 'inherit',
                  }}
                >
                  {fetchingModels ? '获取中...' : '获取模型'}
                </button>
              </div>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                style={{
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--lg-border, rgba(148,163,184,0.3))',
                  background: 'transparent',
                  color: 'inherit',
                }}
              />
              {models.length > 0 && (
                <select
                  value={models.some((m) => m.id === model) ? model : ''}
                  onChange={(e) => { if (e.target.value) setModel(e.target.value); }}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--lg-border, rgba(148,163,184,0.3))',
                    background: 'var(--lg-panel, #181a20)',
                    color: 'var(--lg-text, #f4f4f5)',
                  }}
                >
                  <option
                    value=""
                    style={{ background: 'var(--lg-panel, #181a20)', color: 'var(--lg-text, #f4f4f5)' }}
                  >
                    {`-- 从已获取的 ${models.length} 个模型中选择 --`}
                  </option>
                  {models.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      style={{ background: 'var(--lg-panel, #181a20)', color: 'var(--lg-text, #f4f4f5)' }}
                    >
                      {m.displayName ? `${m.id} — ${m.displayName}` : m.id}
                    </option>
                  ))}
                </select>
              )}
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span>API Key {cfg?.configured ? `（当前已保存: ${cfg.apiKeyMasked}，留空则保持不变）` : '（必填）'}</span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={cfg?.configured ? '留空保留原 Key，或粘贴新 Key' : 'sk-... / AIza...'}
                style={{
                  padding: '6px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--lg-border, rgba(148,163,184,0.3))',
                  background: 'transparent',
                  color: 'inherit',
                }}
              />
            </label>

            {msg && (
              <div style={{ fontSize: '12px', color: msg.ok ? '#22c55e' : '#ef4444', wordBreak: 'break-word' }}>
                {msg.text}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                disabled={testing || saving}
                onClick={() => void onTest()}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  border: '1px solid var(--lg-border, rgba(148,163,184,0.3))',
                  background: 'transparent',
                  color: 'inherit',
                }}
              >
                {testing ? '测试中...' : '测试连接'}
              </button>
              <button
                type="button"
                disabled={saving || testing}
                onClick={() => void onSave()}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  border: 'none',
                  background: 'var(--lg-accent, #3b82f6)',
                  color: '#fff',
                  fontWeight: 500,
                }}
              >
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

ensureStyles();
initTheme();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(Workbench),
      React.createElement(ApiSettingsOverlay),
    ),
  );
}
