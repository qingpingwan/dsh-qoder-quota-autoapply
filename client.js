window.__ModuleLoader__.load({
  id: '@local/qoder-quota-autoapply',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback, useRef } = React;
    const ROUTE = '/plugins/qoder-quota-autoapply';
    const NS = 'qoder-quota';

    const dict = {
      zh: {
        'section.label': 'Qoder额度',
        'title': 'Qoder 额度自动申请',
        'subtitle': '监控 Qoder 积分余额（个人+加量+组织合计），低于阈值时自动登录北大网上服务大厅提交「Qoder额度申请」。',
        'autoSubmit': '低于阈值时自动提交',
        'enabled': '启用定时检查',
        'threshold': '触发阈值（剩余积分）',
        'maxUsage': '最大使用量（总用量上限）',
        'maxUsageHint': '总使用额度超过此值后不再申请',
        'capReached': '已达用量上限',
        'submittedPending': '已申请·待恢复',
        'interval': '检查间隔（分钟）',
        'fastInterval': '低额度检查间隔（分钟）',
        'fastThreshold': '快速检查阈值',
        'reason': '申请事由',
        'save': '保存设置',
        'saved': '已保存',
        'accounts': '账户映射',
        'accountsHint': '把 Qoder 账号与校园账号一一对应；密码用于自动登录网上服务大厅。',
        'qoderAccount': 'Qoder 账号',
        'pkuUsername': '校园学工号',
        'password': '校园密码',
        'add': '添加映射',
        'adding': '验证并添加…',
        'remove': '删除',
        'enabledCol': '启用',
        'credits': '剩余积分',
        'used': '已用',
        'refresh': '刷新余额',
        'checkNow': '立即检查',
        'applyNow': '立即申请',
        'dryRun': '预检(不提交)',
        'passwordSet': '密码已保存',
        'passwordMissing': '未设密码',
        'setPassword': '改密码',
        'lastSubmit': '上次提交',
        'never': '从未',
        'noAccounts': '尚未添加映射。请先在下方添加 Qoder 账号 ↔ 校园账号。',
        'noQoder': '未在 dsh-connect-qoder 中找到账号，请先在该插件配置 PAT。',
        'selectQoder': '选择 Qoder 账号',
        'errLogin': '登录验证失败',
        'loading': '加载中…',
        'low': '低于阈值',
        'ok': '充足',
        'action': '操作',
        'status': '状态',
        'confirmApply': '确认立即申请？将真实提交额度申请。',
        'result': '结果',
      },
      en: {
        'section.label': 'Qoder quota',
        'title': 'Qoder quota auto-apply',
        'subtitle': 'Watch Qoder credits (base+addon+org total); when below the threshold, sign in to the PKU service hall and submit the quota application.',
        'autoSubmit': 'Auto-submit below threshold',
        'enabled': 'Enable periodic check',
        'threshold': 'Threshold (remaining credits)',
        'maxUsage': 'Max total usage cap',
        'maxUsageHint': 'Stop applying once total usage exceeds this',
        'capReached': 'usage cap reached',
        'submittedPending': 'applied·awaiting refill',
        'interval': 'Check interval (minutes)',
        'fastInterval': 'Low-balance check interval (min)',
        'fastThreshold': 'Fast-check threshold',
        'reason': 'Application reason',
        'save': 'Save settings',
        'saved': 'Saved',
        'accounts': 'Account mappings',
        'accountsHint': 'Map each Qoder account to a campus account; the password drives automatic sign-in.',
        'qoderAccount': 'Qoder account',
        'pkuUsername': 'Campus ID',
        'password': 'Campus password',
        'add': 'Add mapping',
        'adding': 'Validating…',
        'remove': 'Remove',
        'enabledCol': 'On',
        'credits': 'Credits left',
        'used': 'used',
        'refresh': 'Refresh',
        'checkNow': 'Check now',
        'applyNow': 'Apply now',
        'dryRun': 'Pre-check',
        'passwordSet': 'Password set',
        'passwordMissing': 'No password',
        'setPassword': 'Change password',
        'lastSubmit': 'Last submit',
        'never': 'never',
        'noAccounts': 'No mappings yet. Add a Qoder account ↔ campus account below.',
        'noQoder': 'No accounts found in dsh-connect-qoder; configure a PAT there first.',
        'selectQoder': 'Select Qoder account',
        'errLogin': 'Login validation failed',
        'loading': 'Loading…',
        'low': 'below threshold',
        'ok': 'sufficient',
        'action': 'Action',
        'status': 'Status',
        'confirmApply': 'Apply now? This submits a real quota application.',
        'result': 'Result',
      },
    };

    async function api(path, opts) {
      const r = await fetch(ROUTE + path, { credentials: 'same-origin', headers: { accept: 'application/json', ...(opts && opts.body ? { 'content-type': 'application/json' } : {}) }, ...opts });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
      return j;
    }

    const css = `
.qq-wrap{color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.6;padding:4px 2px 24px;max-width:760px}
.qq-h1{font-size:16px;font-weight:600;margin:0 0 4px}
.qq-sub{color:var(--dsw-alias-label-secondary);margin:0 0 18px}
.qq-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:14px 16px;margin-bottom:14px}
.qq-card h2{font-size:13px;font-weight:600;margin:0 0 10px}
.qq-row{display:flex;align-items:center;gap:10px;margin:8px 0;flex-wrap:wrap}
.qq-row label.qq-lbl{min-width:180px;color:var(--dsw-alias-label-secondary)}
.qq-input,.qq-select,.qq-textarea{background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:6px;color:var(--dsw-alias-label-primary);padding:5px 8px;font-size:13px;font-family:inherit}
.qq-input:focus,.qq-select:focus,.qq-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.qq-textarea{width:100%;min-height:52px;resize:vertical}
.qq-num{width:90px}
.qq-btn{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:6px 14px;font-size:13px;cursor:pointer}
.qq-btn:hover{border-color:var(--dsw-alias-brand-primary)}
.qq-btn:disabled{opacity:.5;cursor:default}
.qq-btn.primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);border-color:var(--dsw-alias-brand-primary);font-weight:600}
.qq-btn.ghost{background:transparent;color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2)}
.qq-btn.danger{background:transparent;color:var(--dsw-alias-state-error-primary);border:1px solid var(--dsw-alias-state-error-primary)}
.qq-switch{position:relative;width:38px;height:22px;border-radius:11px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);cursor:pointer;flex:none;padding:0}
.qq-switch[aria-checked="true"]{background:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}
.qq-switch .qq-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);transition:left .15s}
.qq-switch[aria-checked="true"] .qq-knob{left:18px;background:var(--dsw-alias-bg-base);border-color:var(--dsw-alias-bg-base)}
.qq-maplist{display:flex;flex-direction:column;gap:10px}
.qq-map{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:10px 12px}
.qq-map-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.qq-map-name{font-weight:600}
.qq-map-spacer{flex:1}
.qq-map-meta{display:flex;gap:14px;flex-wrap:wrap;color:var(--dsw-alias-label-secondary);font-size:12px;margin-top:6px}
.qq-map-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.qq-map-actions .qq-btn{padding:4px 10px;font-size:12.5px}
.qq-pill{display:inline-block;padding:1px 8px;border-radius:10px;font-size:11.5px;border:1px solid}
.qq-pill.low{background:transparent;color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.qq-pill.ok{background:transparent;color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}
.qq-pill.cap{background:transparent;color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.qq-pill.pending{background:transparent;color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.qq-muted{color:var(--dsw-alias-label-secondary)}
.qq-err{color:var(--dsw-alias-state-error-primary);margin:6px 0}
.qq-ok{color:var(--dsw-alias-state-success-primary);margin:6px 0}
.qq-addgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:10px 0}
.qq-msg{margin:8px 0;padding:8px 10px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);white-space:pre-wrap}
`;

    function Switch({ checked, onChange, label }) {
      return h('button', {
        type: 'button', className: 'qq-switch', role: 'switch', 'aria-checked': checked ? 'true' : 'false', 'aria-label': label,
        onClick: () => onChange(!checked),
      }, h('span', { className: 'qq-knob' }));
    }

    function QuotaSection(props) {
      const t = (props && props.t) || ((k) => (dict.zh[k] || k));
      const [state, setState] = useState(null);
      const [credits, setCredits] = useState({});
      const [err, setErr] = useState('');
      const [msg, setMsg] = useState('');
      const [busy, setBusy] = useState(false);
      const [form, setForm] = useState({ qoderAccountId: '', pkuUsername: '', password: '' });
      const [draft, setDraft] = useState(null);
      const mounted = useRef(true);

      const load = useCallback(async () => {
        try {
          const s = await api('/state');
          if (!mounted.current) return;
          setState(s); setDraft({ ...s.config });
          setErr('');
        } catch (e) { if (mounted.current) setErr(String(e.message || e)); }
      }, []);

      const refreshCredits = useCallback(async (mappings) => {
        const list = mappings || (state && state.mappings) || [];
        const next = {};
        await Promise.all(list.map(async (m) => {
          try { next[m.qoderAccountId] = await api('/credits?accountId=' + encodeURIComponent(m.qoderAccountId)); }
          catch (e) { next[m.qoderAccountId] = { error: String(e.message || e) }; }
        }));
        if (mounted.current) setCredits((c) => ({ ...c, ...next }));
      }, [state]);

      useEffect(() => { mounted.current = true; load(); return () => { mounted.current = false; }; }, [load]);
      useEffect(() => { if (state) refreshCredits(state.mappings); }, [state && state.mappings.length]);

      const saveConfig = async () => {
        setBusy(true); setMsg(''); setErr('');
        try {
          await api('/config', { method: 'POST', body: JSON.stringify(draft) });
          setMsg(t('saved')); await load();
        } catch (e) { setErr(String(e.message || e)); }
        finally { setBusy(false); }
      };

      const addMapping = async () => {
        if (!form.qoderAccountId || !form.pkuUsername || !form.password) { setErr(t('qoderAccount') + ' / ' + t('pkuUsername') + ' / ' + t('password') + ' ?'); return; }
        setBusy(true); setMsg(''); setErr('');
        try {
          await api('/accounts?action=add', { method: 'POST', body: JSON.stringify(form) });
          setForm({ qoderAccountId: '', pkuUsername: '', password: '' });
          setMsg(t('saved')); await load();
        } catch (e) { setErr(t('errLogin') + ': ' + String(e.message || e)); }
        finally { setBusy(false); }
      };

      const removeMapping = async (m) => {
        setBusy(true);
        try { await api('/accounts?action=remove', { method: 'POST', body: JSON.stringify({ qoderAccountId: m.qoderAccountId, pkuUsername: m.pkuUsername }) }); await load(); }
        catch (e) { setErr(String(e.message || e)); }
        finally { setBusy(false); }
      };

      const toggleMapping = async (m, enabled) => {
        try { await api('/accounts?action=toggle', { method: 'POST', body: JSON.stringify({ qoderAccountId: m.qoderAccountId, pkuUsername: m.pkuUsername, enabled }) }); await load(); }
        catch (e) { setErr(String(e.message || e)); }
      };

      const changePassword = async (m) => {
        const pwd = window.prompt(t('setPassword') + ' — ' + m.pkuUsername);
        if (!pwd) return;
        setBusy(true); setErr(''); setMsg('');
        try { await api('/accounts?action=password', { method: 'POST', body: JSON.stringify({ pkuUsername: m.pkuUsername, password: pwd }) }); setMsg(t('saved')); await load(); }
        catch (e) { setErr(t('errLogin') + ': ' + String(e.message || e)); }
        finally { setBusy(false); }
      };

      const mergeResults = (results) => {
        if (!Array.isArray(results)) return;
        const next = {};
        for (const r of results) if (r && r.qoderAccountId && r.credits) next[r.qoderAccountId] = r.credits;
        if (Object.keys(next).length) setCredits((c) => ({ ...c, ...next }));
      };

      const runCheck = async (force) => {
        setBusy(true); setMsg(''); setErr('');
        try { const r = await api('/check', { method: 'POST', body: JSON.stringify({ force }) }); mergeResults(r.results); setMsg(t('result') + ': ' + JSON.stringify(r.results || r)); await load(); }
        catch (e) { setErr(String(e.message || e)); }
        finally { setBusy(false); }
      };

      const runApply = async (m, dryRun) => {
        if (!dryRun && !window.confirm(t('confirmApply'))) return;
        setBusy(true); setMsg(''); setErr('');
        try {
          const r = await api('/apply', { method: 'POST', body: JSON.stringify({ qoderAccountId: m.qoderAccountId, dryRun, force: false }) });
          mergeResults(r.results);
          setMsg(t('result') + ': ' + JSON.stringify(r.results)); await load();
        } catch (e) { setErr(String(e.message || e)); }
        finally { setBusy(false); }
      };

      if (!state || !draft) {
        return h('div', { className: 'qq-wrap' }, h('style', null, css), err ? h('div', { className: 'qq-err' }, err) : h('div', { className: 'qq-muted' }, t('loading')));
      }

      const qoderOpts = state.qoderAccounts || [];
      const nameOf = (id) => { const a = qoderOpts.find((x) => x.id === id); return a ? a.accountName : id; };

      return h('div', { className: 'qq-wrap' },
        h('style', null, css),
        h('div', { className: 'qq-h1' }, t('title')),
        h('p', { className: 'qq-sub' }, t('subtitle')),

        // global settings
        h('div', { className: 'qq-card' },
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('autoSubmit')), h(Switch, { checked: draft.autoSubmit, label: t('autoSubmit'), onChange: (v) => setDraft({ ...draft, autoSubmit: v }) })),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('enabled')), h(Switch, { checked: draft.enabled, label: t('enabled'), onChange: (v) => setDraft({ ...draft, enabled: v }) })),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('threshold')), h('input', { className: 'qq-input qq-num', type: 'number', value: draft.threshold, onChange: (e) => setDraft({ ...draft, threshold: Number(e.target.value) }) })),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('maxUsage')), h('input', { className: 'qq-input qq-num', type: 'number', value: draft.maxTotalUsage, onChange: (e) => setDraft({ ...draft, maxTotalUsage: Number(e.target.value) }) }), h('span', { className: 'qq-muted', style: { fontSize: 11 } }, t('maxUsageHint'))),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('interval')), h('input', { className: 'qq-input qq-num', type: 'number', value: draft.checkIntervalMinutes, onChange: (e) => setDraft({ ...draft, checkIntervalMinutes: Number(e.target.value) }) })),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('fastInterval')), h('input', { className: 'qq-input qq-num', type: 'number', value: draft.fastCheckIntervalMinutes, onChange: (e) => setDraft({ ...draft, fastCheckIntervalMinutes: Number(e.target.value) }) })),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('fastThreshold')), h('input', { className: 'qq-input qq-num', type: 'number', value: draft.fastThreshold, onChange: (e) => setDraft({ ...draft, fastThreshold: Number(e.target.value) }) })),
          h('div', { className: 'qq-row' }, h('label', { className: 'qq-lbl' }, t('reason'))),
          h('textarea', { className: 'qq-textarea', value: draft.reason, onChange: (e) => setDraft({ ...draft, reason: e.target.value }) }),
          h('div', { className: 'qq-row', style: { marginTop: 10 } },
            h('button', { className: 'qq-btn primary', disabled: busy, onClick: saveConfig }, t('save')),
            h('button', { className: 'qq-btn ghost', disabled: busy, onClick: () => runCheck(false) }, t('checkNow')),
          ),
        ),

        // mappings
        h('div', { className: 'qq-card' },
          h('h2', null, t('accounts')),
          h('p', { className: 'qq-muted', style: { margin: '0 0 10px' } }, t('accountsHint')),
          state.mappings.length === 0 ? h('p', { className: 'qq-muted' }, t('noAccounts')) :
          h('div', { className: 'qq-maplist' }, state.mappings.map((m) => {
            const c = credits[m.qoderAccountId];
            const total = c && typeof c.total === 'number' ? c.total : null;
            const used = c && typeof c.totalUsed === 'number' ? c.totalUsed : null;
            const low = total !== null && total < draft.threshold;
            const capped = used !== null && used >= draft.maxTotalUsage;
            const pending = !!m.submittedLow && low;
            return h('div', { className: 'qq-map', key: m.qoderAccountId + '|' + m.pkuUsername },
              h('div', { className: 'qq-map-head' },
                h('span', { className: 'qq-map-name' }, nameOf(m.qoderAccountId)),
                total === null ? null : h('span', { className: 'qq-pill ' + (capped ? 'cap' : (pending ? 'pending' : (low ? 'low' : 'ok'))) }, capped ? t('capReached') : (pending ? t('submittedPending') : (low ? t('low') : t('ok')))),
                h('span', { className: 'qq-map-spacer' }),
                h(Switch, { checked: m.enabled, label: t('enabledCol'), onChange: (v) => toggleMapping(m, v) }),
              ),
              h('div', { className: 'qq-map-meta' },
                h('span', null, t('pkuUsername') + ': ' + m.pkuUsername),
                h('span', { className: m.passwordSet ? 'qq-muted' : 'qq-err' }, m.passwordSet ? t('passwordSet') : t('passwordMissing')),
              ),
              h('div', { className: 'qq-map-meta' },
                c && c.error ? h('span', { className: 'qq-err' }, c.error) :
                h('span', null, t('credits') + ': ' + (total === null ? '…' : total), used !== null ? h('span', { className: 'qq-muted' }, ' / ' + t('used') + ' ' + used) : null),
                h('span', { className: 'qq-muted' }, t('lastSubmit') + ': ' + (m.lastSubmitAt ? new Date(m.lastSubmitAt).toLocaleString() : t('never'))),
              ),
              h('div', { className: 'qq-map-actions' },
                h('button', { className: 'qq-btn ghost', disabled: busy, onClick: () => runApply(m, true) }, t('dryRun')),
                h('button', { className: 'qq-btn primary', disabled: busy || capped || pending, onClick: () => runApply(m, false) }, t('applyNow')),
                h('button', { className: 'qq-btn ghost', disabled: busy, onClick: () => changePassword(m) }, t('setPassword')),
                h('button', { className: 'qq-btn danger', disabled: busy, onClick: () => removeMapping(m) }, t('remove')),
              ),
            );
          })),
          h('div', { className: 'qq-row', style: { marginTop: 8 } },
            h('button', { className: 'qq-btn ghost', disabled: busy, onClick: () => refreshCredits() }, t('refresh')),
          ),

          // add form
          qoderOpts.length === 0 ? h('p', { className: 'qq-err' }, t('noQoder')) :
          h('div', { style: { marginTop: 12, borderTop: '1px solid var(--dsw-alias-border-l1)', paddingTop: 12 } },
            h('div', { className: 'qq-addgrid' },
              h('select', { className: 'qq-select', value: form.qoderAccountId, onChange: (e) => setForm({ ...form, qoderAccountId: e.target.value }) },
                h('option', { value: '' }, t('selectQoder')),
                qoderOpts.map((a) => h('option', { key: a.id, value: a.id }, a.accountName + ' (' + a.id + ')')),
              ),
              h('input', { className: 'qq-input', placeholder: t('pkuUsername'), value: form.pkuUsername, onChange: (e) => setForm({ ...form, pkuUsername: e.target.value }) }),
              h('input', { className: 'qq-input', type: 'password', placeholder: t('password'), value: form.password, onChange: (e) => setForm({ ...form, password: e.target.value }) }),
              h('button', { className: 'qq-btn primary', disabled: busy, onClick: addMapping }, busy ? t('adding') : t('add')),
            ),
          ),
        ),

        err ? h('div', { className: 'qq-err' }, err) : null,
        msg ? h('div', { className: 'qq-msg' }, msg) : null,
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        try { ctx.effect(() => ctx.locale.register(NS, dict), 'qoder-quota: dictionaries'); } catch (e) {}
        const t = ctx.locale.bind(NS);
        ctx.slots.inject('settings.section', () => {
          const disposers = [];
          disposers.push(ctx.slots.register({
            name: 'settings.section', id: 'qoder-quota-autoapply', order: 35,
            label: () => t('section.label'), locale: NS,
            inject: () => ({ t }),
          }, QuotaSection));
          try {
            const iconDisposer = ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
              name: 'settings.section.icon', id: 'qoder-quota-autoapply', locale: NS,
            }, function Icon() {
              return h('svg', { viewBox: '0 0 64 64', width: 18, height: 18, 'aria-hidden': true },
                h('rect', { x: 8, y: 20, width: 34, height: 24, rx: 5, fill: 'none', stroke: 'currentColor', strokeWidth: 4 }),
                h('rect', { x: 44, y: 27, width: 6, height: 10, rx: 2, fill: 'currentColor' }),
                h('rect', { x: 13, y: 25, width: 11, height: 14, rx: 2, fill: 'currentColor' }),
              );
            }));
            if (typeof iconDisposer === 'function') disposers.push(iconDisposer);
          } catch (e) {}
          return () => { for (const d of disposers) try { d(); } catch (e) {} };
        });
      },
    };
  },
});