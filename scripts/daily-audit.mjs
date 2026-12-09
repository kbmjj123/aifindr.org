#!/usr/bin/env node
// 每日自动审核（阶段一：只写本地报告，不回写站点）
//   node scripts/daily-audit.mjs                 # 默认跑 10 个待审工具
//   node scripts/daily-audit.mjs --limit=3       # 指定数量
//   node scripts/daily-audit.mjs --dry-run       # 只列出将处理的目标
//   node scripts/daily-audit.mjs --recheck-days=7  # 7 天前的记录允许重跑
//
// 流程：GET /api/admin/pending → 逐个跑 L1(audit) → L2(probe) → L3(try) → 写 reports/daily-audit/
// 凭证从 .env 读取（AIFINDR_ADMIN_TOKEN / AIFINDR_BASE_URL / CHROME_PATH），.env 已被 gitignore。

import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ENV_FILE = resolve(ROOT, '.env')
const LOG_DIR = resolve(ROOT, 'reports/daily-audit')
const HISTORY_FILE = resolve(LOG_DIR, 'audited.json')

const argv = process.argv.slice(2)
const arg = (name, fallback = '') => {
  const hit = argv.find(a => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}
const has = name => argv.includes(`--${name}`)
const LIMIT = Math.max(1, Number(arg('limit', '10')) || 10)
const RECHECK_DAYS = Math.max(0, Number(arg('recheck-days', '30')) || 30)
const ORDER = arg('order', 'asc') // asc = 先提交的优先（FIFO）；desc = 最新优先
const DRY_RUN = has('dry-run')

// ── .env 极简解析（无第三方依赖）──────────────────────────
function parseEnv(text) {
  const out = {}
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m) continue
    out[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return out
}

const env = parseEnv(await readFile(ENV_FILE, 'utf8').catch(() => {
  console.error(`读不到 ${ENV_FILE}，请先配置 AIFINDR_ADMIN_TOKEN`)
  process.exit(1)
}))
const BASE = env.AIFINDR_BASE_URL || 'https://aifindr.org'
const TOKEN = env.AIFINDR_ADMIN_TOKEN
if (!TOKEN) {
  console.error('.env 缺少 AIFINDR_ADMIN_TOKEN')
  process.exit(1)
}

// ── token 过期守卫（JWT 7 天有效，无 refresh）────────────
function tokenExpiry(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
    return payload.exp ? payload.exp * 1000 : null
  } catch { return null }
}
const expMs = tokenExpiry(TOKEN)
if (expMs && expMs < Date.now()) {
  console.error(`✗ 管理员 token 已于 ${new Date(expMs).toISOString()} 过期。`)
  console.error('  请重新登录 aifindr.org，从 localStorage["aifindr-token"] 复制新 token 更新 .env 后重试。')
  process.exit(2)
}
if (expMs && expMs - Date.now() < 2 * 86400000) {
  console.warn(`⚠ token 将在 ${new Date(expMs).toISOString()} 过期（不足 2 天），尽快更新 .env`)
}

const DAY = new Date().toISOString().slice(0, 10)
const LOG_FILE = resolve(LOG_DIR, `${DAY}.log`)
const SUMMARY_FILE = resolve(LOG_DIR, `${DAY}.json`)
await mkdir(LOG_DIR, { recursive: true })

function logLine(msg) {
  console.log(msg)
  return appendFile(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`)
}

// ── 拉待审列表 ──────────────────────────────────────────
async function fetchPending() {
  const headers = { Authorization: `Bearer ${TOKEN}` }
  const all = []
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${BASE}/api/admin/pending?status=pending&page=${page}&pageSize=50`, { headers })
    if (res.status === 401 || res.status === 403) {
      throw new Error(`管理接口鉴权失败（HTTP ${res.status}），token 无效或权限不足`)
    }
    if (!res.ok) throw new Error(`管理接口返回 HTTP ${res.status}`)
    const data = await res.json()
    const batch = data.tools || data.items || []
    all.push(...batch)
    if (batch.length < 50 || all.length >= (data.total || 0)) break
  }
  // 默认先提交的优先（FIFO）：按 submitted_at 升序，旧的先审
  all.sort((a, b) => String(a.submitted_at || '').localeCompare(String(b.submitted_at || '')))
  if (ORDER === 'desc') all.reverse()
  return all
}

function hostOf(website) {
  try { return new URL(website).hostname.replace(/^www\./, '') } catch { return '' }
}

// ── 跑一个子进程，stdout/stderr 落日志 ──────────────────
function runStep(label, script, args) {
  return new Promise(done => {
    const child = spawn(process.execPath, [resolve(ROOT, 'scripts', script), ...args], {
      cwd: ROOT,
      env: { ...process.env, CHROME_PATH: env.CHROME_PATH || process.env.CHROME_PATH || '' },
    })
    let out = ''
    const collect = chunk => { out += chunk.toString() }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.on('close', code => {
      appendFile(LOG_FILE, `\n--- ${label} (exit ${code}) ---\n${out}\n`).then(() => done({ code, out }))
    })
    child.on('error', err => {
      appendFile(LOG_FILE, `\n--- ${label} (error) ---\n${err.stack}\n`).then(() => done({ code: 1, out: err.stack }))
    })
  })
}

// ── 主流程 ──────────────────────────────────────────────
await logLine(`=== 每日审核开始 · ${DAY} · limit=${LIMIT} · recheck=${RECHECK_DAYS}d ===`)

let pending
try {
  pending = await fetchPending()
} catch (err) {
  await logLine(`✗ 拉取待审失败：${err.message}`)
  console.error(err.message)
  process.exit(3)
}

let history = {}
try { history = JSON.parse(await readFile(HISTORY_FILE, 'utf8')) } catch { /* 首次运行 */ }

const cutoff = Date.now() - RECHECK_DAYS * 86400000
const seen = new Set()
const fresh = pending.filter(t => {
  const host = hostOf(t.website)
  if (!host || seen.has(host)) return false
  const last = history[host] ? Date.parse(history[host]) : 0
  if (last && last >= cutoff) return false
  seen.add(host)
  return true
})

const targets = fresh.slice(0, LIMIT)
await logLine(`待审总数 ${pending.length} · 可处理 ${fresh.length} · 本次 ${targets.length}`)

if (DRY_RUN) {
  console.log(targets.map(t => `${t.id}\t${t.name}\t${hostOf(t.website)}`).join('\n'))
  process.exit(0)
}
if (!targets.length) {
  await logLine('没有可处理的目标，结束')
  process.exit(0)
}

const results = []
for (const [i, t] of targets.entries()) {
  const host = hostOf(t.website)
  const label = `[${i + 1}/${targets.length}] ${host}`
  await logLine(`${label} 开始`)
  const r = { id: t.id, name: t.name, host, website: t.website, submitted_at: t.submitted_at }

  const s1 = await runStep(`${label} L1`, 'audit-submissions.mjs', [
    `--domain=${host}`,
    `--name=${t.name || ''}`,
    `--website=${t.website || ''}`,
    `--category=${t.category || 'other'}`,
    `--pricing=${t.pricing || ''}`,
    `--desc=${t.short_description || t.meta_description || ''}`,
    '--recheck',
  ])
  const s2 = await runStep(`${label} L2`, 'probe-evidence.mjs', [`--host=${host}`, '--recheck'])
  const s3 = await runStep(`${label} L3`, 'try-tool.mjs', [`--only=${host}`, '--timeout=90'])
  r.l1 = s1.code; r.l2 = s2.code; r.l3 = s3.code

  // 真正的判定结果（退出码 0 只代表脚本没崩，不代表通过）
  try {
    const tri = JSON.parse(await readFile(resolve(ROOT, 'reports/submissions-triage.json'), 'utf8'))
    const row = (Array.isArray(tri) ? tri : tri.items || []).find(x => x.host === host)
    r.l1verdict = row?.verdict || 'UNKNOWN'
    r.l1reasons = row?.reasons || []
  } catch { r.l1verdict = 'UNKNOWN' }
  r.l2verdict = /取证：0 个站点/.test(s2.out) ? 'SKIP'
    : /淘汰 1/.test(s2.out) ? 'REJECT'
      : /进入 L3 1/.test(s2.out) ? 'PASS'
        : /复核 1/.test(s2.out) ? 'MANUAL' : 'UNKNOWN'
  try {
    const ev = JSON.parse(await readFile(resolve(ROOT, 'reports/evidence', `${host}.json`), 'utf8'))
    r.l3verdict = ev.verdict || 'UNKNOWN'
    r.l3reasons = ev.reasons || []
  } catch { r.l3verdict = 'NO_EVIDENCE' }

  history[host] = new Date().toISOString()
  results.push(r)
  await logLine(`${label} 完成 L1=${r.l1verdict} L2=${r.l2verdict} L3=${r.l3verdict}`)
}

await writeFile(HISTORY_FILE, JSON.stringify(history, null, 2))
const summary = { date: DAY, generatedAt: new Date().toISOString(), targets: results.length, results }
await writeFile(SUMMARY_FILE, JSON.stringify(summary, null, 2))
await logLine(`=== 每日审核结束 · 汇总 → ${SUMMARY_FILE} ===`)
