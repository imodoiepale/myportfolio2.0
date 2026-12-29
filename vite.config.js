import { defineConfig, loadEnv } from 'vite'
import vercel from './vercel.json' with { type: 'json' }

// Runs the functions in api/ while developing and previewing, the same way the host runs them online.
const functions = () => {
  const mount = (server) => { server.middlewares.use(async (req, res, next) => {
    for (const { key, value } of vercel.headers[0].headers) if (server.config.command !== 'serve' || server.config.isProduction) res.setHeader(key, value)
    req.url = req.url.replace(/^\/(admin|book)\/?(?=\?|$)/, '/$1.html')
    const m = /^\/api\/([a-z]+)(?:\?|$)/.exec(req.url ?? ''); if (!m) return next()
    try {
      const file = new URL(`./api/${m[1]}.js`, import.meta.url), mod = await import(file.href).catch((e) => { if (e.code === 'ERR_MODULE_NOT_FOUND') return null; throw e }), fn = mod?.[req.method]; if (!fn) { res.statusCode = mod ? 405 : 404; return res.end() }
      const chunks = []; for await (const c of req) chunks.push(c); const headers = new Headers(Object.entries(req.headers).filter(([k]) => !k.startsWith(':')).map(([k, v]) => [k, String(v)])); headers.set('x-real-ip', req.socket.remoteAddress ?? 'local')
      const r = await fn(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined })); res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()))
    } catch (e) { console.error(e); res.statusCode = 500; res.end() }
  }) }
  return { name: 'functions', configureServer: mount, configurePreviewServer: mount }
}
export default defineConfig(({ mode }) => {
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[k] ??= v // the functions read plain environment variables
  return { plugins: [functions()], build: { chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'admin.html', 'book.html'] } } }
})
