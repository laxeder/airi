import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import YAML from 'yaml'

const root = path.resolve(process.cwd(), 'packages/i18n/src/locales')
const srcDir = path.join(root, 'en')
const dstDir = path.join(root, 'pt-BR')
const model = 'gemma4:e2b'
const OLLAMA = 'http://127.0.0.1:11434/api/chat'
const PROGRESS_FILE = '/tmp/i18n-progress.json'
const BATCH = 20
const CONCURRENCY = 2

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])
}

function protect(text) {
  const tokens = []
  let out = text
  const add = (m) => {
    const i = tokens.length
    tokens.push(m)
    return `⟦${i}⟧`
  }
  // fenced code blocks and inline code
  out = out.replace(/```[\s\S]*?```/g, add)
  out = out.replace(/`[^`\n]*`/g, add)
  // HTML tags
  out = out.replace(/<\/?[a-z][^>\n]*>/gi, add)
  // URLs
  out = out.replace(/https?:\/\/[^\s)>\]]+/g, add)
  // vue-i18n simple placeholders and literal braces, including nested nothing
  out = out.replace(/\{[^{}\n]*\}/g, add)
  // linked messages
  out = out.replace(/@:[\w.-]+/g, add)
  return { text: out, tokens }
}

function restore(text, tokens) {
  let out = text
  for (let i = 0; i < tokens.length; i++) {
    const token = `⟦${i}⟧`
    if (!out.includes(token))
      return null
    out = out.split(token).join(tokens[i])
  }
  // reject invented tokens
  if (/⟦\d+⟧/.test(out))
    return null
  return out
}

function collect(obj, prefix, list) {
  if (typeof obj === 'string') {
    list.push({ path: prefix, text: obj })
    return
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) collect(v, prefix ? `${prefix}.${k}` : k, list)
  }
}

function setPath(obj, dotted, value) {
  const parts = dotted.split('.')
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]]
  cur[parts[parts.length - 1]] = value
}

const schema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['items'],
}

const system = `You translate user-interface strings from English to Brazilian Portuguese (pt-BR) for a desktop AI companion app called AIRI.
Rules:
- Translate every input string to natural Brazilian Portuguese.
- Keep the original meaning, tone and level of formality.
- Tokens like ⟦0⟧, ⟦1⟧ are placeholders: copy each one exactly once into the translation, in a natural position. Never translate or remove them.
- Keep markdown formatting, newlines and leading/trailing whitespace where meaningful.
- Do not add explanations. Return JSON with an "items" array containing exactly one translation per input item, in the same order.`

async function translateOnce(items) {
  const payload = items.map((item, i) => ({ i, text: protect(item.text) }))
  const user = JSON.stringify(payload.map(p => ({ i: p.i, text: p.text.text })))
  const body = {
    model,
    stream: false,
    think: false,
    format: schema,
    options: { temperature: 0.1, num_predict: 4096 },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  }
  const res = await fetch(OLLAMA, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) })
  if (!res.ok)
    throw new Error(`ollama ${res.status}: ${await res.text()}`)
  const json = await res.json()
  let parsed
  try {
    parsed = JSON.parse(json.message?.content ?? '')
  }
  catch {
    parsed = null
  }
  const arr = Array.isArray(parsed?.items) ? parsed.items : null
  if (!arr || arr.length !== items.length)
    return null
  const results = []
  for (let i = 0; i < items.length; i++) {
    const restored = restore(String(arr[i] ?? ''), payload[i].text.tokens)
    if (restored === null || !restored.trim())
      return null
    results.push(restored)
  }
  return results
}

async function translateBatch(items) {
  if (items.length === 1) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const result = await translateOnce(items)
        if (result)
          return result
      }
      catch (e) { console.warn('single retry', e.message) }
    }
    console.warn(`FALLBACK ORIGINAL for ${items[0].path}`)
    return [items[0].text]
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await translateOnce(items)
      if (result)
        return result
    }
    catch (e) { console.warn('batch retry', e.message) }
  }
  const mid = Math.ceil(items.length / 2)
  const left = await translateBatch(items.slice(0, mid))
  const right = await translateBatch(items.slice(mid))
  return [...left, ...right]
}

async function mapPool(list, limit, fn) {
  const out = Array.from({ length: list.length })
  let next = 0
  async function worker() {
    while (next < list.length) {
      const idx = next++
      out[idx] = await fn(list[idx], idx)
    }
  }
  await Promise.all(Array.from({ length: limit }, worker))
  return out
}

fs.mkdirSync(dstDir, { recursive: true })
let progress = {}
try {
  progress = JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8'))
}
catch {}
function saveProgress() {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progress), 'utf8')
}
const files = walk(srcDir).filter(f => f.endsWith('.yaml'))
for (const file of files) {
  const rel = path.relative(srcDir, file)
  const outFile = path.join(dstDir, rel)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  if (fs.existsSync(outFile)) {
    console.info(`skip existing ${rel}`)
    continue
  }
  const doc = YAML.parse(fs.readFileSync(file, 'utf8'))
  const leaves = []
  collect(doc, '', leaves)
  progress[rel] ??= {}
  const pending = leaves.filter(leaf => typeof progress[rel][leaf.path] !== 'string')
  const batches = []
  for (let i = 0; i < pending.length; i += BATCH) batches.push(pending.slice(i, i + BATCH))
  console.info(`${rel}: ${leaves.length} strings, ${pending.length} pending in ${batches.length} batches`)
  let done = 0
  await mapPool(batches, CONCURRENCY, async (batch) => {
    const translated = await translateBatch(batch)
    for (let i = 0; i < batch.length; i++) progress[rel][batch[i].path] = translated[i]
    saveProgress()
    done += batch.length
    if (done % 200 < BATCH)
      console.info(`  ${rel}: ${done}/${pending.length}`)
  })
  for (const leaf of leaves) {
    if (typeof progress[rel][leaf.path] === 'string')
      setPath(doc, leaf.path, progress[rel][leaf.path])
  }
  fs.writeFileSync(outFile, YAML.stringify(doc, { lineWidth: 0 }), 'utf8')
  console.info(`wrote ${rel}`)
}
// copy index.ts wrappers
for (const file of walk(srcDir).filter(f => f.endsWith('.ts'))) {
  const rel = path.relative(srcDir, file)
  const outFile = path.join(dstDir, rel)
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.copyFileSync(file, outFile)
}
console.info('DONE')
