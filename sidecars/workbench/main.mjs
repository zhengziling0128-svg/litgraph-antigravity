import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiKeyHostServices } from './llm-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST_ENTRY_URL = new URL('../../lib/index.js', import.meta.url).href;

function resolveSidecarPreloadPath() {
  const candidates = [];
  const dataDir = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
  if (typeof dataDir === 'string' && dataDir.trim() !== '') {
    for (let d = path.resolve(dataDir); d !== path.dirname(d); d = path.dirname(d)) {
      if (path.basename(d) === 'sidecar_data') {
        candidates.push(path.join(path.dirname(d), 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'));
        break;
      }
    }
  }
  if (process.env.ANTIGRAVITY_APP_DATA_DIR) {
    candidates.push(path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'));
  }
  const geminiHome = process.env.GEMINI_HOME || path.join(os.homedir(), '.gemini');
  for (const product of ['antigravity', 'antigravity-ide', 'antigravity-cli']) {
    candidates.push(path.join(geminiHome, product, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'));
  }
  return candidates.find((p) => fs.existsSync(p)) || '';
}

function resolveDataRoot() {
  const envRoot = process.env.LITGRAPH_DATA_ROOT;
  if (typeof envRoot === 'string' && envRoot.trim() !== '') {
    return path.resolve(envRoot.trim());
  }
  const dshRoot = path.join(os.homedir(), '.dsh', 'litgraph');
  if (fs.existsSync(path.join(dshRoot, 'library.json'))) {
    return dshRoot;
  }
  const geminiHome = process.env.GEMINI_HOME || path.join(os.homedir(), '.gemini');
  return path.join(geminiHome, 'antigravity', 'litgraph');
}

const PORT = Number.parseInt(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || '0', 10) || 0;
const UI_TOKEN = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '';
const DATA_ROOT = resolveDataRoot();
const SIDECAR_PRELOAD_PATH = resolveSidecarPreloadPath();

const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const PRELOAD_JS = SIDECAR_PRELOAD_PATH ? fs.readFileSync(SIDECAR_PRELOAD_PATH, 'utf8') : '';

const services = createApiKeyHostServices();
const routes = new Map();

const { apply } = await import(HOST_ENTRY_URL);

const ctx = {
  llm: services.llm,
  attachments: services.attachments,
  webServer: {
    register(route) {
      routes.set(route.path, route.handler);
      return () => routes.delete(route.path);
    },
  },
  get(name) {
    if (name === 'llm') return services.llm;
    if (name === 'attachments') return services.attachments;
    if (name === 'agentDefaultModel') return services.agentDefaultModel;
    return null;
  },
  effect(fn) {
    return fn();
  },
};

apply(ctx, { dataRoot: DATA_ROOT });

function sendJson(res, status, data) {
  if (!res.headersSent) {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
  }
  res.end(JSON.stringify(data));
}

function readJson(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error('body too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const s = Buffer.concat(chunks).toString('utf8').trim();
        resolve(s ? JSON.parse(s) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function validateToken(req, url) {
  if (!UI_TOKEN) return true;
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  const provided = req.headers['x-sidecar-token'] || url.searchParams.get('token');
  return provided === UI_TOKEN;
}

let listeningPort = PORT;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://127.0.0.1:${listeningPort || 80}`);

    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(INDEX_HTML);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/preload.js') {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
      res.end(PRELOAD_JS);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/app.js') {
      const appPath = path.join(__dirname, 'app.js');
      if (!fs.existsSync(appPath)) {
        res.writeHead(404);
        res.end('app.js not built');
        return;
      }
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(fs.readFileSync(appPath));
      return;
    }

    if (!validateToken(req, url)) {
      sendJson(res, 401, { error: 'unauthorized' });
      return;
    }

    if (url.pathname === '/api/litgraph/ag-llm-config') {
      if (req.method === 'GET') {
        sendJson(res, 200, services.getPublicConfig());
        return;
      }
      if (req.method === 'POST') {
        const body = await readJson(req);
        sendJson(res, 200, services.saveConfig(body));
        return;
      }
      sendJson(res, 405, { error: 'method not allowed' });
      return;
    }

    if (url.pathname === '/api/litgraph/ag-llm-test' && req.method === 'POST') {
      const result = await services.testConnection();
      sendJson(res, 200, result);
      return;
    }

    if (url.pathname === '/api/litgraph/ag-llm-models' && req.method === 'POST') {
      const body = await readJson(req);
      const result = await services.fetchRemoteModels(body);
      sendJson(res, 200, result);
      return;
    }

    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin.startsWith('plugin://')) {
      req.headers.origin = `http://127.0.0.1:${listeningPort}`;
    }

    const handler = routes.get(url.pathname);
    if (handler) {
      await handler(req, res);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const addr = server.address();
  listeningPort = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log(`[sidecar] listening on 127.0.0.1:${listeningPort}`);
});
