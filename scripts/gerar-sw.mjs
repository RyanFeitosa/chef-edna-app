// Gera dist/sw.js (a partir de scripts/sw-template.js) e dist/offline.html, para o app abrir 100% offline.
// O nome do cache vem do conteúdo dos arquivos: o mesmo site gera o mesmo sw.js (sem "atualização" falsa).
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const dist = path.resolve(process.env.DIST || 'dist')

fs.writeFileSync(path.join(dist, 'offline.html'), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#8a1a24"><title>Sem internet · Chef Edna</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;font:16px/1.5 system-ui,sans-serif;background:#f3f1f0;color:#231a1d}
main{max-width:420px;background:#fff;border-radius:24px;padding:28px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.08)}
h1{font:600 24px Georgia,serif;margin:0 0 8px}button{margin-top:16px;min-height:44px;padding:0 24px;border:0;border-radius:999px;background:#8a1a24;color:#fff;font-size:16px;cursor:pointer}
@media (prefers-color-scheme:dark){body{background:#151012;color:#f3ecee}main{background:#1d1618}}</style></head>
<body><main><h1>Sem internet</h1><p>Não consegui abrir o app agora e ainda não há uma cópia guardada neste aparelho. Conecte-se uma vez para o app ficar disponível sem internet.</p>
<button onclick="location.reload()">Tentar de novo</button></main></body></html>
`)

const files = []
const walk = (d) => fs.readdirSync(d).forEach((f) => {
  const p = path.join(d, f)
  if (fs.statSync(p).isDirectory()) walk(p)
  else if (f !== 'sw.js' && !f.endsWith('.map') && !f.startsWith('_')) files.push('/' + path.relative(dist, p).split(path.sep).join('/'))
})
walk(dist)
files.sort()

// O que o app precisa para abrir: página, código principal, fontes, ícones, manifestos e a imagem de reserva
const ESSENCIAL = /^\/(assets\/index-[^/]+\.(js|css)|fonts\/|icon|favicon|apple-touch|manifest|img\/|offline\.html)/
const essenciais = ['/', ...files.filter((f) => ESSENCIAL.test(f))]
const opcionais = files.filter((f) => f !== '/index.html' && !ESSENCIAL.test(f))

const h = crypto.createHash('sha1')
for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(dist, f))) }
const version = h.digest('hex').slice(0, 10)

const tpl = fs.readFileSync(path.join(here, 'sw-template.js'), 'utf8')
const sw = tpl
  .replace('__CACHE__', `chef-edna-${version}`)
  .replace('__ESSENCIAIS__', JSON.stringify(essenciais))
  .replace('__OPCIONAIS__', JSON.stringify(opcionais))
fs.writeFileSync(path.join(dist, 'sw.js'), sw)
console.log(`sw.js: cache chef-edna-${version}, ${essenciais.length} essenciais + ${opcionais.length} opcionais`)
