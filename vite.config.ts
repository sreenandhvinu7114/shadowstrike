import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import type {Plugin} from 'vite';
import {defineConfig} from 'vite';

function parseAppUrl(raw?: string): URL | null {
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

const NOOP_VITE_CLIENT_MODULE = `
const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}

export function injectQuery(url) {
  return url;
}

export class ErrorOverlay extends HTMLElement {
  constructor(err) {
    super();
    this.textContent = err?.message || 'Vite error';
  }
}
if (typeof customElements !== 'undefined' && !customElements.get('vite-error-overlay')) {
  customElements.define('vite-error-overlay', ErrorOverlay);
}
`;

function createHmrShimPlugin(disableHmr: boolean): Plugin {
  return {
    name: 'ai-studio-no-ws-hmr-client',
    apply: 'serve',
    configureServer(server) {
      if (!disableHmr) return;
      server.middlewares.use((req, res, next) => {
        const urlPath = req.url?.split('?')[0];
        if (urlPath === '/@vite/client') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(NOOP_VITE_CLIENT_MODULE);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(() => {
  const appUrl = parseAppUrl(process.env.APP_URL);
  const isCloudReverseProxy = Boolean(appUrl && appUrl.protocol === 'https:');
  // Google AI Studio cloud reverse proxies (ais-dev / ais-pre) do not guarantee
  // persistent HMR WebSockets, and Vite 8 still connects /@vite/client WS even when
  // server.hmr=false. Disable HMR + shim /@vite/client when DISABLE_HMR=true or in
  // AI Studio cloud preview unless explicitly opted in via ENABLE_CLOUD_HMR=true.
  const disableHmr =
    process.env.DISABLE_HMR === 'true' ||
    (isCloudReverseProxy && process.env.ENABLE_CLOUD_HMR !== 'true');

  const wsConfig = disableHmr
    ? (false as const)
    : appUrl
      ? {
          protocol: appUrl.protocol === 'https:' ? ('wss' as const) : ('ws' as const),
          host: appUrl.hostname,
          clientPort: appUrl.port
            ? Number(appUrl.port)
            : appUrl.protocol === 'https:'
              ? 443
              : 80,
        }
      : undefined;

  return {
    plugins: [
      createHmrShimPlugin(disableHmr),
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'three'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      allowedHosts: true as const,
      hmr: !disableHmr,
      ws: wsConfig,
    },
  };
});
