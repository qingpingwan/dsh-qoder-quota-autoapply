/**
 * Qoder quota auto-apply (PKU wsyy) — multi-account edition.
 *
 * Watches each mapped Qoder account's total remaining credits (base + addon +
 * org). When a mapping's balance drops below the threshold and autoSubmit is on,
 * signs in to wsyy.pku.edu.cn with the mapped PKU account (IAAA SSO, RSA password)
 * and submits the "Qoder额度申请" matter (app 575).
 *
 * Settings UI lives in client.js (settings.section "Qoder额度"); it talks to the
 * loopback HTTP routes registered below. All network I/O is plain HTTPS.
 */
import { request as httpsRequest } from 'node:https'
import { publicEncrypt, constants as cryptoConstants, createPublicKey } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'qoder-quota-autoapply'
export const inject = ['credentials']

// Minimal Standard-Schema validator with defaults (no external dependency).
function field(type, def, required = false) {
  return {
    '~standard': {
      version: 1, vendor: 'qoder-quota',
      validate(value) {
        if (value === undefined || value === null) {
          if (required) return { issues: [{ message: 'required' }] };
          return { value: def };
        }
        if (type === 'number') { const n = Number(value); return Number.isFinite(n) ? { value: n } : { issues: [{ message: 'expected number' }] }; }
        if (type === 'boolean') return typeof value === 'boolean' ? { value } : { issues: [{ message: 'expected boolean' }] };
        if (type === 'string') return typeof value === 'string' ? { value } : { issues: [{ message: 'expected string' }] };
        return { value };
      },
    },
  };
}
const mappingSchema = {
  '~standard': {
    version: 1, vendor: 'qoder-quota',
    validate(v) {
      if (!v || typeof v !== 'object') return { issues: [{ message: 'expected mapping object' }] };
      if (typeof v.qoderAccountId !== 'string' || typeof v.pkuUsername !== 'string') return { issues: [{ message: 'qoderAccountId/pkuUsername must be strings' }] };
      return { value: { qoderAccountId: v.qoderAccountId, pkuUsername: v.pkuUsername, enabled: v.enabled !== false } };
    },
  },
};
const accountsSchema = {
  '~standard': {
    version: 1, vendor: 'qoder-quota',
    validate(v) {
      if (v === undefined || v === null) return { value: [] };
      if (!Array.isArray(v)) return { issues: [{ message: 'accounts must be an array' }] };
      const out = [];
      for (const item of v) { const r = mappingSchema['~standard'].validate(item); if (r.issues) return r; out.push(r.value); }
      return { value: out };
    },
  },
};
const configFields = {
  enabled: field('boolean', true),
  autoSubmit: field('boolean', true),
  threshold: field('number', 1000),
  maxTotalUsage: field('number', 41000),
  checkIntervalMinutes: field('number', 10),
  fastCheckIntervalMinutes: field('number', 3),
  fastThreshold: field('number', 1500),
  appId: field('number', 575),
  reason: field('string', '使用ai进行agent社会模拟从而开展调查研究'),
  qoderRegion: field('string', 'cn'),
  accounts: accountsSchema,
};
export const Config = {
  '~standard': {
    version: 1, vendor: 'qoder-quota',
    validate(value) {
      const src = (value && typeof value === 'object') ? value : {};
      const out = {};
      for (const [k, f] of Object.entries(configFields)) {
        const r = f['~standard'].validate(src[k]);
        if (r.issues) return { issues: r.issues.map((i) => ({ ...i, path: [k] })) };
        out[k] = r.value;
      }
      return { value: out };
    },
  },
};

const WSYY = 'https://wsyy.pku.edu.cn'
const IAAA = 'https://iaaa.pku.edu.cn'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36'
const QODER_OPENAPI = { cn: 'https://openapi.qoder.com.cn', global: 'https://openapi.qoder.sh' }
const ROUTE = '/plugins/qoder-quota-autoapply'

// ---------------------------------------------------------------------------
// Minimal cookie-aware HTTPS client.
// ---------------------------------------------------------------------------
class Http {
  constructor() { this.cookies = new Map() }
  cookieHeader() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ') }
  storeCookies(sc) {
    if (!sc) return
    for (const line of sc) {
      const first = line.split(';')[0]; const eq = first.indexOf('=')
      if (eq > 0) this.cookies.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim())
    }
  }
  raw(method, url, { headers = {}, body = null, signal } = {}) {
    return new Promise((resolve, reject) => {
      const u = new URL(url)
      const h = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', ...headers }
      const cookie = this.cookieHeader(); if (cookie) h.Cookie = cookie
      let payload = null
      if (body != null) {
        if (body instanceof URLSearchParams) { payload = Buffer.from(body.toString()); h['Content-Type'] = 'application/x-www-form-urlencoded'; h['Content-Length'] = payload.length }
        else if (body.multipart) { payload = body.buffer; h['Content-Type'] = 'multipart/form-data; boundary=' + body.boundary; h['Content-Length'] = payload.length }
        else if (typeof body === 'string') { payload = Buffer.from(body); h['Content-Length'] = payload.length }
        else { payload = Buffer.from(JSON.stringify(body)); h['Content-Type'] = 'application/json'; h['Content-Length'] = payload.length }
      }
      const req = httpsRequest(u, { method, headers: h }, (res) => {
        this.storeCookies(res.headers['set-cookie'])
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8'), url }))
      })
      req.on('error', reject)
      if (signal) {
        if (signal.aborted) { req.destroy(new Error('aborted')); return }
        signal.addEventListener('abort', () => req.destroy(new Error('aborted')), { once: true })
      }
      if (payload) req.write(payload)
      req.end()
    })
  }
  async fetch(method, url, opts = {}, maxRedirects = 8) {
    let current = url
    for (let i = 0; i <= maxRedirects; i++) {
      const r = await this.raw(method, current, opts)
      if ([301, 302, 303, 307, 308].includes(r.status) && r.headers.location) {
        current = new URL(r.headers.location, current).toString(); method = 'GET'; opts = { ...opts, body: null }; continue
      }
      return r
    }
    throw new Error('too many redirects')
  }
  async json(method, url, opts) {
    const r = await this.fetch(method, url, opts)
    try { return { ...r, json: JSON.parse(r.body) } } catch { return { ...r, json: null } }
  }
}

function multipart(fields) {
  const boundary = '----qoderquota' + Math.random().toString(36).slice(2)
  const parts = []
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`))
  parts.push(Buffer.from(`--${boundary}--\r\n`))
  return { multipart: true, boundary, buffer: Buffer.concat(parts) }
}

// ---------------------------------------------------------------------------
// Qoder accounts + credits.
// ---------------------------------------------------------------------------
function readQoderAccounts(region) {
  const file = join(homedir(), '.dsh', `.qoder-accounts.${region}.json`)
  if (!existsSync(file)) return []
  try { return (JSON.parse(readFileSync(file, 'utf8')).accounts) || [] } catch { return [] }
}

async function readQoderCredits(region, accountId, signal) {
  const accounts = readQoderAccounts(region)
  const acc = accounts.find((a) => a.id === accountId) || accounts[0]
  if (!acc || !acc.pat) throw new Error('未找到对应 Qoder 账号的 PAT')
  const openapi = QODER_OPENAPI[region] || QODER_OPENAPI.cn
  const http = new Http()
  const ex = await http.json('POST', openapi + '/api/v1/jobToken/exchange', { body: { personal_token: acc.pat }, signal })
  const tok = ex.json && (ex.json.token || ex.json.job_token || ex.json.jobToken)
  if (!tok) throw new Error('Qoder jobToken 交换失败: ' + (ex.body || '').slice(0, 160))
  const use = await http.json('GET', openapi + '/sash/api/v2/me/usage', { headers: { Authorization: 'Bearer ' + tok, 'cosy-clienttype': '10' }, signal })
  const usage = use.json && use.json.qoderUsage
  if (!usage) throw new Error('Qoder 用量读取失败: ' + (use.body || '').slice(0, 160))
  const remain = (q) => q && typeof q.total === 'number' ? Math.max(q.total - (q.used || 0), 0) : (q && typeof q.remaining === 'number' ? q.remaining : 0)
  const base = remain(usage.userQuota), addon = remain(usage.addOnQuota)
  const org = usage.orgResourcePackage && typeof usage.orgResourcePackage.cap === 'number' ? Math.max(usage.orgResourcePackage.cap - (usage.orgResourcePackage.used || 0), 0) : 0
  const usedOf = (q) => q && typeof q.used === 'number' ? q.used : 0
  const totalUsed = usedOf(usage.userQuota) + usedOf(usage.addOnQuota) + usedOf(usage.orgResourcePackage)
  return { accountId: acc.id, accountName: acc.accountName || acc.id, total: base + addon + org, totalUsed, packages: { base, addon, org }, isQuotaExceeded: !!usage.isQuotaExceeded, refreshAt: usage.refreshAt || null }
}

// ---------------------------------------------------------------------------
// PKU IAAA login -> wsyy session.
// ---------------------------------------------------------------------------
function rsaEncrypt(pem, text) {
  return publicEncrypt({ key: createPublicKey(pem), padding: cryptoConstants.RSA_PKCS1_PADDING }, Buffer.from(text, 'utf8')).toString('base64')
}

async function wsyyLogin(username, password, signal) {
  const http = new Http()
  const target = `${WSYY}/fe/taskCenter/matterApplication?app_id=575`
  const land = await http.fetch('GET', `${WSYY}/api/login/main?redirect_url=${encodeURIComponent(target)}`, { signal })
  if (!land.url.includes('iaaa.pku.edu.cn')) throw new Error('登录跳转未到达 IAAA')
  const m = land.url.match(/redirectUrl=([^&]+)/); const redir = m ? decodeURIComponent(m[1]) : null
  if (!redir) throw new Error('无法解析 IAAA redirectUrl')
  const pk = await http.json('GET', IAAA + '/iaaa/getPublicKey.do', { signal })
  const show = await http.json('GET', IAAA + '/iaaa/isShowCode.do', { signal })
  if (show.json && show.json.success) throw new Error('IAAA 要求图形验证码，请手动登录一次')
  let enc = password, keyVersion = ''
  if (pk.json && pk.json.success && pk.json.key) { enc = rsaEncrypt(pk.json.key, password); keyVersion = pk.json.version || '' }
  const form = new URLSearchParams({ appid: 'wsyy', userName: username, password: enc, keyVersion, randCode: '', smsCode: '', otpCode: '', remTrustChk: 'false', redirUrl: redir })
  const login = await http.json('POST', IAAA + '/iaaa/oauthlogin.do', { body: form, headers: { Referer: land.url, 'X-Requested-With': 'XMLHttpRequest' }, signal })
  if (!login.json || !login.json.success) {
    const msg = login.json && login.json.errors ? login.json.errors.msg : (login.body || '').slice(0, 160)
    throw new Error('IAAA 登录失败: ' + msg)
  }
  const sep = redir.includes('?') ? '&' : '?'
  await http.fetch('GET', `${redir}${sep}_rand=${Math.random()}&token=${login.json.token}`, { signal })
  if (!http.cookies.has('process_vd') && !http.cookies.has('low_code_jwt')) throw new Error('登录后未获得 wsyy 会话')
  return http
}

// ---------------------------------------------------------------------------
// wsyy form save + submit.
// ---------------------------------------------------------------------------
function buildFormData(startData, reason, nowMs) {
  const base = startData.form_data || {}
  const out = {}
  for (const form of (startData.forms || [])) {
    const fid = String(form.id)
    const values = { ...(base[fid] || {}) }
    const plugins = (((form.config || {}).plugins || {}).plugins) || {}
    for (const [key, p] of Object.entries(plugins)) {
      const desc = p.description || ''
      if (p.type === 'Input' && desc.includes('申请事由')) values[key] = reason
      else if (p.type === 'Calendar') values[key] = nowMs
      else if (p.type === 'Text' && values[key] === undefined) values[key] = ((p.attr || {}).data || {}).content || ''
    }
    out[fid] = values
  }
  return out
}

async function wsyySubmit(http, cfg, { dryRun = false, signal } = {}) {
  const appId = cfg.appId
  const dep = await http.json('GET', `${WSYY}/site/user/get-start-department?app_id=${appId}`, { signal })
  const departmentId = dep.json && dep.json.d ? dep.json.d.id : 430
  const dr = await http.json('GET', `${WSYY}/site/draft-v2/detail?get_latest=1&app_id=${appId}&fill_task_id=0`, { signal })
  const draft = dr.json && dr.json.e === 'OK' ? (dr.json.d && dr.json.d.info) || null : null
  const sd = await http.json('GET', `${WSYY}/site/form/start-data?app_id=${appId}&department_id=${departmentId}&draft_id=${draft ? draft.id : 0}`, { signal })
  if (!sd.json || sd.json.e !== 'OK') throw new Error('start-data 失败: ' + (sd.body || '').slice(0, 160))
  const start = sd.json.d
  const formData = buildFormData(start, cfg.reason, Date.now())
  const versionId = (draft && draft.app_version_id) || (start.forms && start.forms[0] && start.forms[0].version_id) || ''
  if (dryRun) return { dryRun: true, departmentId, draftId: draft ? draft.id : null, formIds: Object.keys(formData), versionId }
  const save = await http.json('POST', `${WSYY}/site/app/save`, {
    body: multipart({ app_id: String(appId), department_id: String(departmentId), form_data: JSON.stringify(formData), app_version_id: String(versionId), agent_for: '0', sess_id: '', step_action: '1', load_id: start.load_id == null ? '' : String(start.load_id), matter_session: '' }),
    headers: { Referer: `${WSYY}/fe/taskCenter/matterApplication?app_id=${appId}`, Origin: WSYY }, signal,
  })
  if (!save.json || save.json.e !== 'OK') throw new Error('保存表单失败: ' + (save.body || '').slice(0, 240))
  const sessId = save.json.d && save.json.d.id
  if (!sessId) throw new Error('保存表单未返回 sess_id')
  const startProc = await http.json('POST', `${WSYY}/site/app/start`, {
    body: multipart({ sess_id: String(sessId), data: JSON.stringify({ fill_task_id: 0 }), draft_id: draft ? String(draft.id) : '' }),
    headers: { Referer: `${WSYY}/fe/taskCenter/matterApplication?app_id=${appId}`, Origin: WSYY }, signal,
  })
  if (!startProc.json || startProc.json.e !== 'OK') throw new Error('发起流程失败: ' + (startProc.body || '').slice(0, 240))
  return { submitted: true, sessId, draftId: draft ? draft.id : null }
}

// ---------------------------------------------------------------------------
// HTTP route helpers.
// ---------------------------------------------------------------------------
function json(res, status, body) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}
function loopbackOrigin(req) {
  const o = req.headers.origin
  if (o === undefined) return true
  return /^http:\/\/127\.0\.0\.1:\d+$/.test(o) || /^http:\/\/localhost:\d+$/.test(o)
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let total = 0
    req.on('data', (c) => { total += c.length; if (total > 1e6) { reject(new Error('body too large')); req.destroy() } else chunks.push(c) })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

// ---------------------------------------------------------------------------
// Plugin runtime.
// ---------------------------------------------------------------------------
export function apply(ctx, config) {
  const state = { perAccount: {}, lastCheckAt: 0, busy: false }
  const log = (...a) => { try { ctx.logger?.info?.('[qoder-quota]', ...a) } catch {} }

  // Durable per-account submit latch: once submitted while low, do not submit
  // again until the balance recovers to >= threshold. Survives restarts.
  const stateFile = join(homedir(), '.dsh', 'qoder-quota-autoapply-state.json')
  try {
    if (existsSync(stateFile)) {
      const saved = JSON.parse(readFileSync(stateFile, 'utf8'))
      if (saved && typeof saved === 'object') state.perAccount = saved.perAccount || {}
    }
  } catch {}
  const persist = () => { try { writeFileSync(stateFile, JSON.stringify({ perAccount: state.perAccount }, null, 2)) } catch (e) { log('persist failed', String(e && e.message || e)) } }
  persist()
  const stOf = (id) => state.perAccount[id] || (state.perAccount[id] = { lastSubmitAt: 0, submittedLow: false, lastError: null, lastCredits: null })

  const credKey = (username) => `qoder-quota-autoapply/pku-${username}`
  async function getPassword(username) {
    const rec = await ctx.credentials.readRecord(credKey(username))
    if (rec && rec.kind === 'grant' && rec.payload && rec.payload.password) return rec.payload.password
    if (rec && rec.kind === 'api-key' && rec.value) return rec.value
    return null
  }
  async function setPassword(username, password) {
    await ctx.credentials.modifyRecord(credKey(username), async () => ({ kind: 'grant', payload: { username, password } }))
  }

  async function saveConfig(change) {
    const entry = ctx.fiber?.entry
    const editor = ctx.get('configEditor')
    if (!entry || !editor) throw new Error('当前 profile 无法保存配置')
    await editor.edit(entry, (current) => change({ ...current }))
  }

  async function evaluateMapping(mapping, { force = false, dryRun = false, signal } = {}) {
    const credits = await readQoderCredits(config.qoderRegion, mapping.qoderAccountId, signal)
    const low = credits.total < config.threshold
    const st = stOf(mapping.qoderAccountId)
    st.lastCredits = credits
    // Balance recovered to >= threshold: clear the submitted-low latch.
    if (!low && st.submittedLow) { st.submittedLow = false; persist() }
    const result = { qoderAccountId: mapping.qoderAccountId, pkuUsername: mapping.pkuUsername, credits, threshold: config.threshold, maxTotalUsage: config.maxTotalUsage, low, submittedLow: !!st.submittedLow, action: 'none' }
    if (!mapping.enabled) { result.action = 'disabled'; return result }
    if (credits.totalUsed >= config.maxTotalUsage) { result.action = 'cap-reached'; result.message = '总使用量已达上限 ' + config.maxTotalUsage + '，不再申请'; return result }
    if (!low && !force) return result
    if (st.submittedLow && !force) { result.action = 'already-submitted'; result.message = '本轮低额度已提交过，待余额回到阈值以上才会再次申请'; return result }
    if (!config.autoSubmit && !force) { result.action = 'notify-only'; return result }
    const password = await getPassword(mapping.pkuUsername)
    if (!password) { result.action = 'no-password'; result.message = '未保存该校园账号密码'; return result }
    try {
      const http = await wsyyLogin(mapping.pkuUsername, password, signal)
      const sub = await wsyySubmit(http, config, { dryRun, signal })
      if (!dryRun) { st.lastSubmitAt = Date.now(); st.submittedLow = true; persist() }
      result.action = dryRun ? 'dry-run-ok' : 'submitted'; result.submit = sub
    } catch (err) {
      st.lastError = { at: Date.now(), message: String(err && err.message || err) }
      result.action = 'error'; result.message = st.lastError.message
    }
    return result
  }

  async function checkAll({ force = false, signal } = {}) {
    if (state.busy) return { busy: true }
    state.busy = true
    const results = []
    try {
      for (const mapping of (config.accounts || [])) {
        try { results.push(await evaluateMapping(mapping, { force, signal })) }
        catch (err) { results.push({ qoderAccountId: mapping.qoderAccountId, action: 'error', message: String(err && err.message || err) }) }
      }
      state.lastCheckAt = Date.now()
    } finally { state.busy = false }
    return { results }
  }

  // No model-facing tools: this plugin runs purely in the background (timer)
  // and is operated through the settings page's loopback HTTP routes below.

  // Loopback HTTP routes for the settings UI --------------------------------
  ctx.inject(['webServer'], (wctx) => {
    const mount = (path, handler) => {
      try { const d = wctx.webServer.register({ kind: 'exact', path, handler }); if (typeof d === 'function') ctx.effect(() => d) } catch {}
    }
    const guard = (req, res) => {
      if (!loopbackOrigin(req)) { json(res, 403, { error: 'forbidden' }); return false }
      return true
    }
    mount(ROUTE + '/state', async (req, res) => {
      if (req.method !== 'GET') return json(res, 405, { error: 'method not allowed' })
      const qoderAccounts = readQoderAccounts(config.qoderRegion).map((a) => ({ id: a.id, accountName: a.accountName || a.id }))
      const mappings = []
      for (const m of (config.accounts || [])) {
        const st = state.perAccount[m.qoderAccountId] || {}
        mappings.push({ ...m, passwordSet: !!(await getPassword(m.pkuUsername)), lastSubmitAt: st.lastSubmitAt || null, submittedLow: !!st.submittedLow, lastCredits: st.lastCredits || null, lastError: st.lastError || null })
      }
      return json(res, 200, {
        config: { enabled: config.enabled, autoSubmit: config.autoSubmit, threshold: config.threshold, maxTotalUsage: config.maxTotalUsage, checkIntervalMinutes: config.checkIntervalMinutes, fastCheckIntervalMinutes: config.fastCheckIntervalMinutes, fastThreshold: config.fastThreshold, appId: config.appId, reason: config.reason, qoderRegion: config.qoderRegion },
        qoderAccounts, mappings, lastCheckAt: state.lastCheckAt || null,
      })
    })
    mount(ROUTE + '/config', async (req, res) => {
      if (!guard(req, res)) return
      if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' })
      let body; try { body = JSON.parse((await readBody(req)) || '{}') } catch { return json(res, 400, { error: 'invalid JSON' }) }
      const allowed = ['enabled', 'autoSubmit', 'threshold', 'maxTotalUsage', 'checkIntervalMinutes', 'fastCheckIntervalMinutes', 'fastThreshold', 'appId', 'reason', 'qoderRegion']
      try {
        await saveConfig((cur) => { for (const k of allowed) if (k in body) cur[k] = body[k]; return cur })
        return json(res, 200, { ok: true })
      } catch (e) { return json(res, 500, { error: String(e && e.message || e) }) }
    })
    mount(ROUTE + '/accounts', async (req, res) => {
      if (!guard(req, res)) return
      if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' })
      let body; try { body = JSON.parse((await readBody(req)) || '{}') } catch { return json(res, 400, { error: 'invalid JSON' }) }
      const action = new URL(req.url ?? '', 'http://127.0.0.1').searchParams.get('action')
      try {
        if (action === 'add') {
          const { qoderAccountId, pkuUsername, password } = body
          if (!qoderAccountId || !pkuUsername) return json(res, 400, { error: 'qoderAccountId 和 pkuUsername 必填' })
          // validate login before storing
          if (password) { await wsyyLogin(pkuUsername, password); await setPassword(pkuUsername, password) }
          else if (!(await getPassword(pkuUsername))) return json(res, 400, { error: '首次添加需提供密码以验证登录' })
          await saveConfig((cur) => {
            const list = Array.isArray(cur.accounts) ? cur.accounts : []
            if (!list.some((m) => m.qoderAccountId === qoderAccountId && m.pkuUsername === pkuUsername)) list.push({ qoderAccountId, pkuUsername, enabled: true })
            cur.accounts = list; return cur
          })
          return json(res, 200, { ok: true })
        }
        if (action === 'remove') {
          const { qoderAccountId, pkuUsername } = body
          await saveConfig((cur) => { cur.accounts = (cur.accounts || []).filter((m) => !(m.qoderAccountId === qoderAccountId && m.pkuUsername === pkuUsername)); return cur })
          return json(res, 200, { ok: true })
        }
        if (action === 'toggle') {
          const { qoderAccountId, pkuUsername, enabled } = body
          await saveConfig((cur) => { cur.accounts = (cur.accounts || []).map((m) => (m.qoderAccountId === qoderAccountId && m.pkuUsername === pkuUsername) ? { ...m, enabled: !!enabled } : m); return cur })
          return json(res, 200, { ok: true })
        }
        if (action === 'password') {
          const { pkuUsername, password } = body
          if (!pkuUsername || !password) return json(res, 400, { error: 'pkuUsername 和 password 必填' })
          await wsyyLogin(pkuUsername, password)
          await setPassword(pkuUsername, password)
          return json(res, 200, { ok: true })
        }
        return json(res, 400, { error: 'unknown action' })
      } catch (e) { return json(res, 502, { error: String(e && e.message || e) }) }
    })
    mount(ROUTE + '/credits', async (req, res) => {
      if (req.method !== 'GET') return json(res, 405, { error: 'method not allowed' })
      const id = new URL(req.url ?? '', 'http://127.0.0.1').searchParams.get('accountId') || undefined
      try { return json(res, 200, await readQoderCredits(config.qoderRegion, id)) }
      catch (e) { return json(res, 502, { error: String(e && e.message || e) }) }
    })
    mount(ROUTE + '/check', async (req, res) => {
      if (!guard(req, res)) return
      if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' })
      let body; try { body = JSON.parse((await readBody(req)) || '{}') } catch { body = {} }
      return json(res, 200, await checkAll({ force: !!body.force }))
    })
    mount(ROUTE + '/apply', async (req, res) => {
      if (!guard(req, res)) return
      if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' })
      let body; try { body = JSON.parse((await readBody(req)) || '{}') } catch { body = {} }
      const targets = (config.accounts || []).filter((m) => !body.qoderAccountId || m.qoderAccountId === body.qoderAccountId)
      const results = []
      for (const m of targets) results.push(await evaluateMapping(m, { force: !!body.force, dryRun: !!body.dryRun }))
      return json(res, 200, { results })
    })
  })

  // Periodic watcher with adaptive interval: fast when any enabled mapping's
  // balance is below fastThreshold, normal otherwise. Self-rescheduling so the
  // cadence reacts to the latest read without a restart.
  if (config.enabled) {
    let stopped = false
    let timer = null
    const nextDelay = () => {
      const fast = (config.accounts || []).some((m) => {
        if (!m.enabled) return false
        const c = state.perAccount[m.qoderAccountId] && state.perAccount[m.qoderAccountId].lastCredits
        return c && typeof c.total === 'number' && c.total < config.fastThreshold
      })
      const minutes = fast ? config.fastCheckIntervalMinutes : config.checkIntervalMinutes
      return Math.max(1, minutes) * 60000
    }
    const tick = async () => {
      if (stopped) return
      try { await checkAll({}) } catch (err) { log('check failed', String(err && err.message || err)) }
      if (!stopped) timer = setTimeout(tick, nextDelay())
    }
    ctx.effect(() => {
      timer = setTimeout(tick, 5000)
      return () => { stopped = true; if (timer) clearTimeout(timer) }
    })
  }
}