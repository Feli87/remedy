import { api } from './copilot.js'
const port = process.argv.includes('--desktop') ? 4319 : 4330,
  handler = api(process.env.NVIDIA_API_KEY || '', 'http://127.0.0.1:' + port)
import http from 'node:http'
import { readFile } from 'node:fs/promises'
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',woff2:'font/woff2',
}
http
  .createServer(async (req, res) => {
    if (req.url === '/api/copilot') return handler(req, res)
    let f = req.url.split('?')[0].slice(1) || 'index.html'
    if (
      ![
        'index.html',
        'air.html',
        'operations.html',
        'operations.css','editorial.css','journey.js','inter-light.woff2','inter.woff2','jet.woff2',
        'operations.js',
        'year.js',
        'director.js', 'validation.js', 'validation.html',
        'air.css',
        'air.js',
        'board.js',
        'estudio.html',
        'app.js',
        'assistant.js',
        'style.css',
        'globe.js',
        'land.json',
        'engine.js',
        'globalsync.html', 'globalsync.js', 'globalsync.css', 'gs-globe.js', 'network.js', 'airports.json',
      ].includes(f)
    )
      return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': types[f.split('.')[1]] + '; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(await readFile(new URL(f, import.meta.url)))
  })
  .listen(port, '127.0.0.1', () =>
    console.log('REMEDY http://127.0.0.1:' + port),
  )
