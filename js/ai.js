/* AI 助手：本地状态 → 上下文 → 对话；支持把建议变成可确认的计划改动 */
(function () {
  const KB = window.KB;
  const KEY = 'kb.ai.key';
  const DEF = { baseURL: 'https://api.deepseek.com/v1', model: 'deepseek-chat' };

  function cfg() {
    const st = KB.state();
    st.ai = st.ai || {};
    st.ai.settings = Object.assign({}, DEF, st.ai.settings || {});
    return st.ai.settings;
  }
  function saveCfg(o) {
    const st = KB.state();
    st.ai = st.ai || { messages: [] };
    st.ai.settings = Object.assign({}, DEF, st.ai.settings || {}, o);
    KB.save();
  }
  function key() {
    return localStorage.getItem(KEY) || '';
  }
  function setKey(k) {
    if (k) localStorage.setItem(KEY, k);
    else localStorage.removeItem(KEY);
  }
  function messages() {
    const st = KB.state();
    st.ai = st.ai || { messages: [] };
    if (!Array.isArray(st.ai.messages)) st.ai.messages = [];
    return st.ai.messages;
  }
  function clearMessages() {
    KB.state().ai.messages = [];
    KB.save();
  }

  /* ---------- 上下文 ---------- */
  function context() {
    const t = KB.today();
    const parts = [KB.memoryMd().trim()];
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = KB.addDays(t, -i);
      const m = KB.minutesOn(d);
      days.push(KB.md(d) + (m ? ' ' + m + 'min' : ' —'));
    }
    const wk = KB.tasksOfWeek(KB.weekId(t));
    const tail = [];
    tail.push('## 明细');
    tail.push('近 7 天时长：' + days.join(' / '));
    tail.push(
      '本周任务：' +
        (wk.length
          ? wk.map((x) => KB.md(x.day) + ' ' + x.material + ' ' + x.quantity + ' [' + (x.status === 'done' ? 'done' : 'todo') + ']').join('；')
          : '未排')
    );
    const ds = KB.dayState(t, false);
    tail.push('今天模式：' + (KB.MODE_LABEL[KB.effectiveMode(t)] || KB.effectiveMode(t)) + '；最低线' + (ds.minDone ? '已完成' : '未完成') + '；今日 ' + KB.minutesOn(t) + ' 分钟');
    return parts.concat(tail).join('\n');
  }

  function systemPrompt() {
    return [
      '你是这个用户的考研学习助手。用户 28 届考研，考 408，数学含高数、线代、概率论。',
      '语气：平静、具体、不劝说、不说教。像一起做事的同伴，不像监工。',
      '',
      '必须遵守的原则：',
      '- 节奏弹性：正常每天 3—4 小时，每周 3—4 天；允许缓冲日、临时全押、纯休息。',
      '- 绝不催补债、不做连续打卡惩罚、不评价“不够努力”。状态差就给 20—30 分钟的最小动作。',
      '- 建议必须具体到：材料 + 数量 + 时间盒 + 验收标准。',
      '- 分析时只用数据说话（时长、错因分布、最低线触发与完成），不空泛鼓励。',
      '- 默认回答 200 字以内；用户要详细再展开。',
      '',
      '需要调整计划时，在回答最后附加一个 ```json 代码块，格式：',
      '{"actions":[ ... ]}',
      '可用动作：',
      '{"type":"add_task","day":"YYYY-MM-DD","material":"880 基础篇·导数","quantity":"5—8 道","timebox":30,"acceptance":"超时看答案→遮答案重做","tier":"core","subject":"math.gs"}',
      '{"type":"set_mode","date":"YYYY-MM-DD","mode":"core|light|min|rest|push"}',
      '{"type":"set_week_day","date":"YYYY-MM-DD","day_type":"core|light|buffer|rest|sick"}',
      '{"type":"set_min_line","options":["数学计算 5 道 或 20—30 分钟","英语单词 20 分钟"]}',
      '不确定就不要改动计划，只给建议。'
    ].join('\n');
  }

  /* ---------- 对话 ---------- */
  async function send(text, onDelta) {
    const list = messages();
    list.push({ role: 'user', content: text, ts: Date.now() });
    if (list.length > 60) list.splice(0, list.length - 60);
    KB.save();

    const api = cfg();
    const k = key();
    if (!k) return { ok: false, error: '还没填 API Key，可以先用「复制上下文给 dsh」。' };

    const body = {
      model: api.model,
      stream: true,
      temperature: 0.7,
      messages: [
        { role: 'system', content: systemPrompt() + '\n\n## 当前状态\n' + context() }
      ].concat(list.slice(-12).map((m) => ({ role: m.role, content: m.content })))
    };

    const url = api.baseURL.replace(/\/$/, '') + '/chat/completions';
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + k },
        body: JSON.stringify(body)
      });
    } catch (e) {
      return { ok: false, error: '请求失败：' + e.message + '（可能是接口没开跨域，可改用「复制上下文给 dsh」）' };
    }
    if (!res.ok) {
      let detail = '';
      try {
        const j = await res.json();
        detail = (j.error && (j.error.message || j.error)) || '';
      } catch (e) {}
      return { ok: false, error: '接口返回 ' + res.status + ' ' + detail };
    }

    const msg = { role: 'assistant', content: '', ts: Date.now() };
    list.push(msg);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let acc = '';
    while (true) {
      const r = await reader.read();
      if (r.done) break;
      buf += dec.decode(r.value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('data:')) continue;
        const data = s.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const j = JSON.parse(data);
          const d = j.choices && j.choices[0] && (j.choices[0].delta || j.choices[0].message);
          if (d && d.content) {
            acc += d.content;
            if (onDelta) onDelta(acc);
          }
        } catch (e) {}
      }
    }
    msg.content = acc;
    KB.save();
    return { ok: true, content: acc };
  }

  /* ---------- 解析与应用计划改动 ---------- */
  function parseActions(text) {
    const out = [];
    const re = /```json\s*([\s\S]*?)```/g;
    let m;
    while ((m = re.exec(text))) {
      try {
        const j = JSON.parse(m[1]);
        if (j && Array.isArray(j.actions)) j.actions.forEach((a) => a && a.type && out.push(a));
      } catch (e) {}
    }
    return out;
  }

  const TYPE_LABEL = {
    add_task: '加任务',
    set_mode: '改今日模式',
    set_week_day: '改当天类型',
    set_min_line: '改最低线'
  };
  const MODE_CN = { core: '正常日', light: '轻量日', min: '最低线', rest: '休息', push: '全押' };
  const WEEK_CN = { core: '核心', light: '轻量', buffer: '缓冲', rest: '休息', sick: '生病' };

  function describe(a) {
    if (a.type === 'add_task') return '加任务：' + (a.day || '') + ' ' + (a.material || '') + ' ' + (a.quantity || '') + '｜' + (a.timebox || 30) + 'min';
    if (a.type === 'set_mode') return '把 ' + (a.date || '') + ' 设为「' + (MODE_CN[a.mode] || a.mode) + '」';
    if (a.type === 'set_week_day') return '把 ' + (a.date || '') + ' 排成「' + (WEEK_CN[a.day_type] || a.day_type) + '」';
    if (a.type === 'set_min_line') return '最低线改为：' + (a.options || []).join(' 或 ');
    return a.type;
  }

  function applyActions(actions) {
    let n = 0;
    actions.forEach((a) => {
      try {
        if (a.type === 'add_task' && a.day && a.material) {
          KB.addTask({
            day: a.day,
            material: a.material,
            quantity: a.quantity || '',
            timebox: Number(a.timebox) || 30,
            acceptance: a.acceptance || '',
            tier: a.tier === 'light' ? 'light' : 'core',
            subject: a.subject || 'math.gs',
            kind: a.kind || 'solo'
          });
          n++;
        } else if (a.type === 'set_mode' && a.date && a.mode) {
          const ds = KB.dayState(a.date, true);
          ds.mode = a.mode;
          n++;
        } else if (a.type === 'set_week_day' && a.date && a.day_type) {
          KB.setWeekDay(KB.weekId(a.date), a.date, a.day_type);
          n++;
        } else if (a.type === 'set_min_line' && Array.isArray(a.options) && a.options.length) {
          const ml = KB.state().config.minLine;
          ml.options = a.options.slice(0, 2).map((txt, i) => ({ subject: i === 0 ? 'math' : 'eng', text: txt }));
          n++;
        }
      } catch (e) {}
    });
    if (n) KB.save();
    return n;
  }

  KB.ai = {
    cfg: cfg,
    saveCfg: saveCfg,
    key: key,
    setKey: setKey,
    messages: messages,
    clearMessages: clearMessages,
    context: context,
    send: send,
    parseActions: parseActions,
    describe: describe,
    applyActions: applyActions,
    TYPE_LABEL: TYPE_LABEL
  };
})();
