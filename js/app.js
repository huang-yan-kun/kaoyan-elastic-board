/* 界面与交互 */
(function () {
  const KB = window.KB;
  const today = KB.today;
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);

  let route = 'board';
  let planWid = KB.weekId(KB.today());
  let logTab = 'time';
  let toastTimer = null;
  let banner = null;
  let aiDraft = '';
  let streaming = false;
  let streamText = '';

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }
  KB.toast = toast;

  const isCompact = () => document.body.classList.contains('compact');

  /* ---------- 通用弹窗 ---------- */
  function openModal(title, hint, body, onSubmit, okText, extraFoot) {
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML =
      '<div class="modal"><h3>' + esc(title) + '</h3>' +
      (hint ? '<div class="hint">' + hint + '</div>' : '') +
      '<div class="mbody">' + body + '</div>' +
      '<div class="modal-foot">' +
      (extraFoot || '') +
      '<button data-m="cancel">取消</button>' +
      (onSubmit ? '<button class="primary" data-m="ok">' + esc(okText || '保存') + '</button>' : '') +
      '</div></div>';
    document.body.appendChild(mask);
    const close = () => mask.remove();
    mask.addEventListener('click', (e) => {
      if (e.target === mask) return close();
      const act = e.target.getAttribute('data-m');
      if (act === 'cancel') return close();
      if (act === 'ok') {
        const ok = onSubmit(mask);
        if (ok !== false) close();
      }
    });
    const first = mask.querySelector('input, textarea, select');
    if (first) setTimeout(() => first.focus(), 60);
    return mask;
  }
  KB.openModal = openModal;

  /* ---------- 计时 ---------- */
  function startTimer(mode) {
    const sug = suggestTask();
    KB.startTimer(mode, sug ? sug.id : null, '');
    render();
    toast(mode === 'solo' ? '开始独立做题计时' : '开始看课/查资料计时');
  }
  function stopTimer() {
    const item = KB.stopTimer();
    render();
    if (item) toast('已记录 ' + item.minutes + ' 分钟 · ' + (item.mode === 'solo' ? '独立做题' : '看课/查资料'));
  }

  function suggestTask() {
    const t = today();
    const todays = KB.tasksFor(t).filter((x) => x.status !== 'done');
    if (todays.length) return todays[0];
    const wid = KB.weekId(t);
    const later = KB.tasksOfWeek(wid)
      .filter((x) => x.status !== 'done' && x.day > t)
      .sort((a, b) => a.day.localeCompare(b.day));
    return later[0] || null;
  }

  function taskLine(t) {
    return esc(t.material) + ' <span class="muted">' + esc(t.quantity) + '</span>';
  }
  function taskMeta(t) {
    return (
      '<span>限时 ' + (t.timebox || '?') + 'min</span><span class="dot"></span>' +
      '<span>' + esc(t.acceptance || '') + '</span>'
    );
  }

  /* ---------- 看板 ---------- */
  function stageHTML(st) {
    if (!st) return '';
    const left = KB.stageLeft(st);
    const sts = KB.state();
    return (
      '<section class="card stage-card">' +
      '<div class="card-head"><div><span class="stage-name">' + esc(st.name) + '</span>' +
      '<div class="stage-goal">' + esc(st.headline) + '</div></div>' +
      '<div class="card-side">' + (left > 0 ? '剩 ' + left + ' 天' : '已到期') + '</div></div>' +
      '<div class="stage-bullets">' +
      (st.bullets || []).map((b) => '<div class="sb">' + esc(b) + '</div>').join('') +
      '</div>' +
      '<div class="always-on">' +
      (sts.alwaysOn || [])
        .map(
          (a) =>
            '<div class="row"><span class="ao-tag">' + esc(KB.SUBJECT_LABEL[a.subject] || a.subject) + '</span>' +
            '<span>' + esc(a.text) + '</span></div>'
        )
        .join('') +
      '</div></section>'
    );
  }

  function modesHTML(mode) {
    const list = [
      ['core', '正常日'],
      ['light', '轻量日'],
      ['min', '最低线'],
      ['rest', '纯休息'],
      ['push', '临时全押']
    ];
    return (
      '<div class="modes">' +
      list
        .map(
          (m) =>
            '<button class="mode-pill' + (mode === m[0] ? ' on' : '') + '" data-act="mode" data-m="' + m[0] + '">' +
            m[1] + '</button>'
        )
        .join('') +
      '</div>'
    );
  }

  function weekCardHTML(wid, range, week) {
    const tasks = KB.tasksOfWeek(wid).slice().sort((a, b) => a.day.localeCompare(b.day));
    const counts = KB.weekCounts(wid);
    const shown = tasks.slice(0, 5);
    const rest = tasks.length - shown.length;
    const body =
      tasks.length === 0
        ? '<div class="muted">本周还没排任务。周日花 10 分钟排一下，或者现在去<a href="#" data-act="tab" data-tab="plan">计划页</a>。</div>'
        : shown
            .map((t) => {
              const done = t.status === 'done' ? ' done' : '';
              const isToday = t.day === today();
              return (
                '<div class="task' + done + '">' +
                '<div class="check" data-act="toggle-task" data-id="' + t.id + '">✓</div>' +
                '<div class="task-body"><div class="task-line1">' +
                (isToday ? '<span class="pill-tag core">今天</span> ' : '') +
                taskLine(t) +
                '</div><div class="task-meta">' +
                '<span class="task-day">' + KB.md(t.day) + ' ' + KB.weekdayCN(t.day) + '</span>' +
                '<span class="dot"></span>' + taskMeta(t) +
                '</div></div></div>'
              );
            })
            .join('') +
          (rest > 0 ? '<div class="muted" style="margin-top:8px">还有 ' + rest + ' 条，去<a href="#" data-act="tab" data-tab="plan">计划页</a>看</div>' : '');
    return (
      '<section class="card">' +
      '<div class="card-head"><div class="card-title">本周核心</div>' +
      '<div class="card-side">' + wid + ' · ' + KB.md(range[0]) + ' → ' + KB.md(range[1]) +
      '　核心 ' + (counts.core || 0) + ' · 轻量 ' + (counts.light || 0) + '</div></div>' +
      (week && week.theme ? '<div class="muted" style="margin:-4px 0 10px">' + esc(week.theme) + '</div>' : '') +
      body +
      '</section>'
    );
  }

  function todayHTML(mode) {
    const t = today();
    const ds = KB.dayState(t, false);
    const sug = suggestTask();
    const todaysMinutes = KB.minutesOn(t);
    if (mode === 'rest') {
      return (
        '<section class="card"><div class="card-head"><div class="card-title">今日</div>' +
        '<div class="card-side">纯休息</div></div>' +
        '<div class="muted">今天休息是计划内的。想动就动一点，不想动就这样过。</div></section>'
      );
    }
    if (mode === 'min') {
      return (
        '<section class="card"><div class="card-head"><div class="card-title">今日</div>' +
        '<div class="card-side">最低线模式</div></div>' +
        '<div class="muted">今天只做最低线，做完就结束。上面那份清单今天不用看。</div></section>'
      );
    }
    const line = sug
      ? '<div class="today-sug">' + taskLine(sug) + '<div class="task-meta" style="margin-top:6px">' + taskMeta(sug) + '</div></div>'
      : '<div class="today-sug">这周还没排任务。<br><span class="muted">先从阶段目标里挑一小块，比如：20 节例题独立重做 1 小节。</span></div>';
    return (
      '<section class="card"><div class="card-head"><div class="card-title">今日建议</div>' +
      '<div class="card-side">已学 ' + todaysMinutes + ' 分钟</div></div>' +
      line +
      '<div class="today-actions">' +
      '<button class="primary" data-act="timer" data-mode="solo">开始独立做题</button>' +
      '<button data-act="timer" data-mode="study">看课 / 查资料</button>' +
      '<button data-act="log">记一笔</button>' +
      '<button data-act="mistake">记错题</button>' +
      '</div></section>'
    );
  }

  function minHTML(ds, mode) {
    const cfg = KB.state().config.minLine;
    const opts = cfg.options || [];
    return (
      '<section class="card min-card">' +
      '<div class="card-head"><div class="card-title">最低线</div>' +
      '<div class="card-side">' + (ds.minDone ? '<span class="min-done-badge">今天已完成</span>' : '做不动就这么办') + '</div></div>' +
      opts
        .map(
          (o, i) =>
            '<div class="min-item"><span class="num">' + (i + 1) + '</span><span>' + esc(o.text) + '</span>' +
            '<button class="mini" data-act="min" data-w="' + esc(o.subject) + '" style="margin-left:auto">' +
            (ds.minDone && ds.minWhich === o.subject ? '已完成' : '标记完成') + '</button></div>'
        )
        .join('') +
      (cfg.mode === 'either' ? '<div class="min-note">状态极差可二选一。记录只是记录，不做评价。</div>' : '') +
      (mode === 'min' && !ds.minDone
        ? '<div class="today-actions"><button class="primary" data-act="finish">做完了，今天收工</button></div>'
        : '') +
      '</section>'
    );
  }

  function restartHTML(gap) {
    const last = KB.lastActiveDate();
    return (
      '<div class="restart"><div class="txt">上次记录是 <b>' + (last ? KB.md(last) : '—') + '</b>，隔了 ' + gap + ' 天。' +
      '今天只要 20—30 分钟：<b>最低线那一格</b>，做完就算接上了。</div>' +
      '<div style="display:flex;gap:8px"><button class="primary" data-act="restart-go">就这个，开始</button>' +
      '<button class="ghost mini" data-act="dismiss-restart">知道了</button></div></div>'
    );
  }

  /* ---------- 紧凑卡 ---------- */
  function compactHTML() {
    const t = today();
    const st = KB.activeStage();
    const wid = KB.weekId(t);
    const tasks = KB.tasksOfWeek(wid)
      .filter((x) => x.tier === 'core' || !x.tier)
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(0, 3);
    const mode = KB.effectiveMode(t);
    const ds = KB.dayState(t, false);
    const sug = suggestTask();
    const minTxt = (KB.state().config.minLine.options || []).map((o) => o.text).join(' 或 ');
    return (
      '<div class="compact-card">' +
      '<div class="cc-head"><span>' + esc(st ? st.name : '') + '</span><span>' +
      (st ? '剩 ' + KB.stageLeft(st) + ' 天' : '') + '</span></div>' +
      '<div class="compact-goal">' + esc(st ? st.headline : '未设阶段') + '</div>' +
      (st && st.bullets && st.bullets[0] ? '<div class="compact-bullet">□ ' + esc(st.bullets[0]) + '</div>' : '') +
      '</div>' +
      '<div class="compact-card">' +
      '<div class="cc-head"><span>本周核心</span><span>' + KB.md(KB.weekRange(wid)[0]) + ' 起</span></div>' +
      (tasks.length
        ? tasks
            .map(
              (x) =>
                '<div class="compact-task' + (x.status === 'done' ? ' done' : '') + '">' +
                '<span class="c-check" data-act="toggle-task" data-id="' + x.id + '"></span>' +
                '<span>' + esc(x.material) + ' <span class="muted">' + esc(x.quantity) + '</span></span></div>'
            )
            .join('')
        : '<div class="muted">本周未排</div>') +
      '</div>' +
      '<div class="compact-card">' +
      '<div class="cc-head"><span>今日 · ' + (KB.MODE_LABEL[mode] || mode) + '</span><span>' + KB.minutesOn(t) + 'min</span></div>' +
      (mode === 'rest'
        ? '<div class="compact-min">今天休息是计划内的。</div>'
        : mode === 'min'
        ? '<div class="compact-min">只做最低线，做完就结束。</div>'
        : '<div class="compact-min">' + (sug ? esc(sug.material) + ' ' + esc(sug.quantity) + '｜' + (sug.timebox || '?') + 'min' : '这周还没排任务') + '</div>') +
      '<div class="compact-min" style="margin-top:6px;color:var(--ink3)">最低线：' + esc(minTxt) + '</div>' +
      '<div class="compact-modes">' +
      '<button class="' + (mode === 'core' ? 'primary' : '') + '" data-act="mode" data-m="core">正常</button>' +
      '<button class="' + (mode === 'light' ? 'primary' : '') + '" data-act="mode" data-m="light">轻量</button>' +
      '<button class="' + (mode === 'min' ? 'primary' : '') + '" data-act="mode" data-m="min">最低线</button>' +
      '<button class="' + (mode === 'rest' ? 'primary' : '') + '" data-act="mode" data-m="rest">休息</button>' +
      '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px">' +
      '<button style="flex:1" data-act="timer" data-mode="solo">开始计时</button>' +
      '<button style="flex:1" data-act="log">记一笔</button>' +
      '</div></div>' +
      (ds.minDone ? '<div class="compact-card"><div class="compact-min">最低线已完成 ' + (ds.minWhich ? '· ' + esc(KB.SUBJECT_LABEL[ds.minWhich] || '') : '') + '</div></div>' : '') +
      '<div class="muted" style="text-align:center;margin-top:4px"><a href="index.html">打开完整看板</a></div>'
    );
  }

  /* ---------- 周计划 ---------- */
  function planHTML() {
    const wid = planWid;
    const range = KB.weekRange(wid);
    const week = KB.getWeek(wid, true);
    const typeName = { core: '核心', light: '轻量', buffer: '缓冲', rest: '休息', sick: '生病' };
    const cells = [];
    for (let i = 0; i < 7; i++) {
      const d = KB.addDays(range[0], i);
      const tp = week.days[d] || '';
      cells.push(
        '<div class="dcell" data-t="' + tp + '" data-act="cycle-day" data-date="' + d + '" title="点击轮换类型">' +
          '<div class="d1">' + KB.md(d) + ' ' + KB.weekdayCN(d).slice(1) + '</div>' +
          '<div class="d2">' + (typeName[tp] || '未排') + '</div>' +
          (d === today() ? '<div class="is-today">今天</div>' : '') +
          '</div>'
      );
    }
    const counts = KB.weekCounts(wid);
    const warn =
      (counts.core || 0) > 3 || (counts.light || 0) > 2
        ? '<div class="muted" style="color:var(--warm);margin-top:8px">排得有点满：核心日建议 2—3 个、轻量日 1—2 个。不改也能用。</div>'
        : '';

    let taskBlocks = '';
    for (let i = 0; i < 7; i++) {
      const d = KB.addDays(range[0], i);
      const list = KB.tasksFor(d);
      const tp = week.days[d];
      taskBlocks +=
        '<div style="margin-top:14px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
        '<div style="font-size:13px;font-weight:500">' + KB.md(d) + ' ' + KB.weekdayCN(d) +
        ' <span class="pill-tag ' + (tp === 'core' ? 'core' : tp === 'light' ? 'light' : '') + '">' +
        (typeName[tp] || '未排') + '</span></div>' +
        '<button class="mini" data-act="add-task" data-date="' + d + '">+ 加任务</button></div>' +
        (list.length
          ? list
              .map(
                (t) =>
                  '<div class="plan-task"><div class="pt-main">' + taskLine(t) +
                  '<div class="pt-sub">' + taskMeta(t) + '</div></div>' +
                  '<button class="icon-btn" data-act="edit-task" data-id="' + t.id + '" title="编辑">✎</button>' +
                  '<button class="icon-btn" data-act="del-task" data-id="' + t.id + '" title="删除">×</button></div>'
              )
              .join('')
          : '<div class="muted" style="padding:6px 0">还没排任务</div>') +
        '</div>';
    }

    return (
      '<section class="card">' +
      '<div class="card-head"><div class="card-title">周计划</div>' +
      '<div class="card-side" style="display:flex;gap:6px">' +
      '<button class="mini" data-act="week-prev">上一周</button>' +
      '<button class="mini" data-act="week-now">本周</button>' +
      '<button class="mini" data-act="week-next">下一周</button></div></div>' +
      '<div style="font-size:13px;color:var(--ink2);margin-bottom:12px">' + wid + '　' + KB.md(range[0]) + ' → ' + KB.md(range[1]) +
      '<div class="muted" style="margin-top:4px">点格子轮换：核心 → 轻量 → 缓冲 → 休息 → 生病</div></div>' +
      '<div class="week-grid">' + cells.join('') + '</div>' +
      '<div class="legend"><i>核心 ' + (counts.core || 0) + '</i><i>轻量 ' + (counts.light || 0) + '</i><i>缓冲 ' + (counts.buffer || 0) +
      '</i><i>休息 ' + (counts.rest || 0) + '</i></div>' +
      warn +
      '<div class="sep"></div>' +
      '<div class="field"><label>本周主题（一句话）</label>' +
      '<input id="week-theme" value="' + esc(week.theme || '') + '" placeholder="例如：高数一轮收尾 · 例题重做 + 880"></div>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:8px"><button data-act="save-week">保存主题</button></div>' +
      taskBlocks +
      '</section>'
    );
  }

  /* ---------- 记录 ---------- */
  function logHTML() {
    const cs = KB.causeStats(14);
    const ms = KB.minStats(14);
    const sm = KB.subjectMinutes(14);
    const st = KB.state();
    const sessions = st.sessions.slice().sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)).slice(0, 30);
    const mistakes = st.mistakes.slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 30);

    const timeTab =
      '<div style="margin-top:12px">' +
      '<div class="stat-row">' +
      '<div class="stat-box"><div class="v">' + KB.minutesOn(today()) + '</div><div class="k">今日分钟</div></div>' +
      '<div class="stat-box"><div class="v">' + ms.triggered + '</div><div class="k">14 天最低线触发</div></div>' +
      '<div class="stat-box"><div class="v">' + ms.done + '</div><div class="k">其中完成</div></div>' +
      '</div>' +
      '<div class="sep"></div>' +
      (sessions.length
        ? sessions
            .map(
              (s) =>
                '<div class="rec-item"><div class="rec-top"><span>' + KB.md(s.date) + ' ' + (s.start || '') + '—' + (s.end || '') +
                '　' + (s.mode === 'solo' ? '独立做题' : '看课/查资料') + '</span><span>' + s.minutes + ' min</span></div>' +
                '<div class="rec-sub">' +
                (s.taskId && KB.taskById(s.taskId) ? esc(KB.taskById(s.taskId).material) : esc(KB.SUBJECT_LABEL[s.subject] || '未关联任务')) +
                (s.note ? ' · ' + esc(s.note) : '') +
                '</div></div>'
            )
            .join('')
        : '<div class="muted">还没有记录。做完一段点底栏的计时就行。</div>') +
      '</div>';

    const mistTab =
      '<div style="margin-top:12px">' +
      '<div class="stat-row">' +
      Object.keys(KB.CAUSE)
        .map((k) => '<div class="stat-box"><div class="v">' + cs[k] + '</div><div class="k">' + KB.CAUSE[k] + '</div></div>')
        .join('') +
      '</div>' +
      '<div class="sep"></div>' +
      (mistakes.length
        ? mistakes
            .map(
              (m) =>
                '<div class="rec-item"><div class="rec-top"><span>' + KB.md(m.date) + '　' + esc(m.source || '') + '</span>' +
                '<span class="pill-tag light">' + (KB.CAUSE[m.cause] || m.cause) + '</span></div>' +
                (m.stepDone ? '<div class="rec-sub">写到：' + esc(m.stepDone) + '</div>' : '') +
                (m.stuckAt ? '<div class="rec-sub">卡在：' + esc(m.stuckAt) + '</div>' : '') +
                '<div class="rec-sub">' + (m.redoneSolo ? '✓ 给提示后独立重做' : '○ 未独立重做') + (m.hint ? '　提示：' + esc(m.hint) : '') + '</div>' +
                '</div>'
            )
            .join('')
        : '<div class="muted">还没有错题记录。</div>') +
      '</div>';

    return (
      '<section class="card">' +
      '<div class="card-head"><div class="card-title">记录</div>' +
      '<div class="card-side">' + Object.keys(sm).map((k) => (KB.SUBJECT_LABEL[k] || k) + ' ' + sm[k] + 'min').join(' · ') + '</div></div>' +
      '<div class="tabbar" style="margin-bottom:0">' +
      '<button class="tab' + (logTab === 'time' ? ' on' : '') + '" data-act="log-tab" data-tab="time">时间</button>' +
      '<button class="tab' + (logTab === 'mist' ? ' on' : '') + '" data-act="log-tab" data-tab="mist">错题</button>' +
      '</div>' +
      (logTab === 'time' ? timeTab : mistTab) +
      '</section>'
    );
  }

  /* ---------- 助手 ---------- */
  function fmtText(s) {
    return esc(s).replace(/\n/g, '<br>');
  }
  function stripActions(s) {
    return String(s || '').replace(/```json[\s\S]*?```/g, '').replace(/```[\s\S]*?```/g, '').trim();
  }

  function aiHTML() {
    const msgs = KB.ai.messages();
    const api = KB.ai.cfg();
    const hasKey = !!KB.ai.key();
    let chat = msgs.length
      ? ''
      : '<div class="muted" style="padding:8px 0 4px">还没有对话。可以直接问，也可以先把上下文复制给 dsh。</div>';
    chat += msgs
      .map((m, i) => {
        if (m.role === 'user') return '<div class="msg user"><div class="bubble">' + fmtText(m.content) + '</div></div>';
        const acts = KB.ai.parseActions(m.content);
        let actHTML = '';
        if (acts.length) {
          actHTML =
            '<div class="apply-box">' +
            acts.map((a) => '<div class="apply-line">· ' + esc(KB.ai.describe(a)) + '</div>').join('') +
            (m.applied
              ? '<div class="muted">已应用</div>'
              : '<button class="mini primary" data-act="apply-actions" data-i="' + i + '">应用这 ' + acts.length + ' 项改动</button>') +
            '</div>';
        }
        return '<div class="msg ai"><div class="bubble">' + fmtText(stripActions(m.content)) + '</div>' + actHTML + '</div>';
      })
      .join('');
    if (streaming) {
      chat +=
        '<div class="msg ai"><div class="bubble" id="streaming">' +
        (streamText ? fmtText(stripActions(streamText)) : '<span class="muted">…</span>') +
        '</div></div>';
    }
    return (
      '<section class="card">' +
      '<div class="card-head"><div class="card-title">AI 助手</div>' +
      '<div class="card-side">' + (hasKey ? esc(api.model) : '未配置 Key') + '</div></div>' +
      '<div class="chat">' + chat + '</div>' +
      '<div class="quick">' +
      ['今天状态差，帮我砍到最低', '分析一下这周', '下周怎么排', '有道题卡住了']
        .map((q) => '<button class="chip" data-act="ai-quick" data-q="' + esc(q) + '">' + q + '</button>')
        .join('') +
      '</div>' +
      '<div class="chat-input"><textarea id="ai-input" rows="2" placeholder="' +
      (hasKey ? '说说现在的情况，或者让它帮你改计划…' : '还没填 API Key，可以先用下面「复制上下文给 dsh」') +
      '">' + esc(aiDraft) + '</textarea>' +
      '<button class="primary" data-act="ai-send"' + (streaming ? ' disabled' : '') + '>发送</button></div>' +
      '<div class="today-actions">' +
      '<button class="mini" data-act="copy-context">复制上下文给 dsh</button>' +
      '<button class="mini" data-act="ai-clear">清空对话</button>' +
      '</div></section>'
    );
  }

  async function aiSend(prefill) {
    if (streaming) return;
    const text = (prefill != null ? prefill : aiDraft).trim();
    if (!text) return;
    aiDraft = '';
    streaming = true;
    streamText = '';
    render();
    const res = await KB.ai.send(text, (acc) => {
      streamText = acc;
      const el = $('#streaming');
      if (el) el.innerHTML = fmtText(stripActions(acc));
      window.scrollTo({ top: document.body.scrollHeight });
    });
    streaming = false;
    streamText = '';
    render();
    if (!res.ok) toast(res.error);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => toast('已复制'));
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('已复制');
    return Promise.resolve();
  }

  function copyContext() {
    const head = '我在用弹性看板记录考研学习，下面是我的当前状态。请基于这些内容给我建议，必要时调整我的周计划。\n\n';
    copyText(head + KB.ai.context());
  }

  /* ---------- 设置 ---------- */
  function settingsHTML() {
    const st = KB.state();
    const p = st.config.profile;
    const ml = st.config.minLine;
    const sync = KB.sync ? KB.sync.cfg() : {};
    return (
      '<section class="card">' +
      '<div class="card-head"><div class="card-title">画像</div></div>' +
      '<div class="form-row"><div class="field"><label>考试年份</label><input id="p-year" value="' + esc(p.examYear) + '"></div>' +
      '<div class="field"><label>专业课</label><input id="p-major" value="' + esc(p.major) + '"></div></div>' +
      '<div class="field" style="margin-bottom:8px"><label>节奏</label><input id="p-rhythm" value="' + esc(p.rhythm) + '"></div>' +
      '<div class="field"><label>原则</label><input id="p-principle" value="' + esc(p.principle) + '"></div>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button data-act="save-profile">保存画像</button></div>' +
      '</section>' +

      '<section class="card">' +
      '<div class="card-head"><div class="card-title">最低线</div></div>' +
      '<div class="field" style="margin-bottom:8px"><label>选项一</label><input id="ml-1" value="' + esc((ml.options[0] || {}).text || '') + '"></div>' +
      '<div class="field" style="margin-bottom:8px"><label>选项二</label><input id="ml-2" value="' + esc((ml.options[1] || {}).text || '') + '"></div>' +
      '<div class="muted">状态极差时两个选一个做即可。</div>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button data-act="save-minline">保存最低线</button></div>' +
      '</section>' +

      '<section class="card">' +
      '<div class="card-head"><div class="card-title">memory 对接</div>' +
      '<div class="card-side">' + (KB.hasFolder() ? '已绑定文件夹' : '未绑定') + '</div></div>' +
      '<div class="muted">导出的 memory.md 可以直接粘贴给 DSH（dsh-user-memory / dsh-memory / 大肥鱼），也可以写进它们读取的目录。</div>' +
      '<div class="today-actions">' +
      '<button class="primary" data-act="copy-memory">复制 memory.md</button>' +
      '<button data-act="download-memory">下载 md</button>' +
      '<button data-act="bind-folder">绑定文件夹并自动写入</button>' +
      '<button data-act="write-folder">立即写入</button>' +
      '</div></section>' +

      '<section class="card">' +
      '<div class="card-head"><div class="card-title">云同步（可选）</div>' +
      '<div class="card-side">手机 ↔ 电脑</div></div>' +
      '<div class="muted">用一个私有 Gist 存数据：填 GitHub Token（gist 权限）和 Gist ID，手机和电脑就共用一份数据。不填则纯本地。</div>' +
      '<div class="field" style="margin-top:10px"><label>Token</label><input id="s-token" type="password" value="' + esc(sync.token || '') + '" placeholder="ghp_..."></div>' +
      '<div class="field" style="margin:8px 0"><label>Gist ID</label><input id="s-gist" value="' + esc(sync.gistId || '') + '" placeholder="gist 链接最后的 ID"></div>' +
      '<div class="today-actions">' +
      '<button data-act="save-sync">保存</button>' +
      '<button data-act="gist-push">上传</button>' +
      '<button data-act="gist-pull">拉取</button>' +
      '</div></section>' +

      '<section class="card">' +
      '<div class="card-head"><div class="card-title">AI 助手</div>' +
      '<div class="card-side">' + (KB.ai.key() ? '已配置' : '未配置') + '</div></div>' +
      '<div class="muted">填一个 OpenAI 兼容接口就能直接在这里聊。Key 只存在本机浏览器，不进 memory 导出、不进 Gist、不进仓库。</div>' +
      '<div class="field" style="margin-top:10px"><label>接口地址</label><input id="ai-url" value="' + esc(KB.ai.cfg().baseURL) + '" placeholder="https://api.deepseek.com/v1"></div>' +
      '<div class="form-row" style="margin-top:8px"><div class="field"><label>模型</label><input id="ai-model" value="' + esc(KB.ai.cfg().model) + '" placeholder="deepseek-chat"></div>' +
      '<div class="field"><label>API Key</label><input id="ai-key" type="password" value="' + esc(KB.ai.key()) + '" placeholder="sk-..."></div></div>' +
      '<div class="today-actions">' +
      '<button data-act="ai-save">保存</button>' +
      '<button data-act="ai-test">测试连接</button>' +
      '<button data-act="ai-clear">清空对话</button>' +
      '</div></section>' +

      '<section class="card">' +
      '<div class="card-head"><div class="card-title">提醒</div>' +
      '<div class="card-side">' + (KB.remind.cfg().enabled ? '已开启 ' + KB.remind.cfg().time : '未开启') + '</div></div>' +
      '<div class="muted">到点只在「今天还什么都没做」时提一句，做完或休息日不打扰。页面开着才生效。</div>' +
      '<div class="form-row" style="margin-top:10px"><div class="field"><label>提醒时间</label><input id="rm-time" type="time" value="' + esc(KB.remind.cfg().time) + '"></div>' +
      '<div class="field"><label>系统通知</label><input value="' + esc(({ granted: '已允许', denied: '已拒绝', default: '未允许', unsupported: '不支持' })[KB.remind.permission()] || KB.remind.permission()) + '" disabled></div></div>' +
      '<div class="today-actions">' +
      '<button data-act="remind-save">保存提醒</button>' +
      '<button data-act="remind-off">关闭提醒</button>' +
      '<button data-act="remind-perm">允许系统通知</button>' +
      '<button data-act="remind-test">测试一条</button>' +
      '</div></section>' +

      '<section class="card">' +
      '<div class="card-head"><div class="card-title">数据</div></div>' +
      '<div class="today-actions">' +
      '<button data-act="export-json">导出数据 JSON</button>' +
      '<button data-act="import-json">导入数据 JSON</button>' +
      '<button data-act="reset">清空重来</button>' +
      '<button data-act="open-compact">打开紧凑悬浮卡</button>' +
      '</div>' +
      '<div class="muted" style="margin-top:10px">版本 ' + (window.APP_VERSION || 'dev') + '　·　数据只存在本机浏览器与你的 Gist 里</div>' +
      '</section>'
    );
  }

  function tabsHTML() {
    return (
      '<div class="tabs-wrap"><div class="tabbar">' +
      [['board', '看板'], ['plan', '计划'], ['log', '记录'], ['ai', '助手'], ['settings', '设置']]
        .map((x) => '<button class="tab' + (route === x[0] ? ' on' : '') + '" data-act="tab" data-tab="' + x[0] + '">' + x[1] + '</button>')
        .join('') +
      '</div></div>'
    );
  }

  function bannerHTML() {
    return (
      '<div class="restart" style="border-style:solid"><div class="txt">' + esc(banner) + '</div>' +
      '<div style="display:flex;gap:8px"><button class="mini" data-act="ai-tab">问助手</button>' +
      '<button class="ghost mini" data-act="dismiss-banner">知道了</button></div></div>'
    );
  }

  /* ---------- 主渲染 ---------- */
  function render() {
    const view = $('#view');
    if (!view) return;
    const mode = KB.effectiveMode(today());
    let html = '';
    if (isCompact()) {
      html = compactHTML();
    } else {
      html += tabsHTML();
      if (banner) html += bannerHTML();
      if (route === 'board') {
        const gap = KB.gapDays();
        const ds = KB.dayState(today(), false);
        if (gap !== null && gap >= 2 && !ds.dismissRestart && mode !== 'rest') html += restartHTML(gap);
        html +=
          modesHTML(mode) +
          stageHTML(KB.activeStage()) +
          weekCardHTML(KB.weekId(today()), KB.weekRange(KB.weekId(today())), KB.getWeek(KB.weekId(today()), false)) +
          todayHTML(mode) +
          minHTML(ds, mode);
      } else if (route === 'plan') html += planHTML();
      else if (route === 'log') html += logHTML();
      else if (route === 'ai') html += aiHTML();
      else if (route === 'settings') html += settingsHTML();
    }
    view.innerHTML = html;
    renderDock();
    renderTop();
    if (route === 'ai' && !isCompact()) window.scrollTo({ top: document.body.scrollHeight });
  }

  function renderTop() {
    const el = $('#today-tag');
    if (el) {
      const t = today();
      el.textContent = t + '　' + KB.weekdayCN(t) + '　' + (KB.MODE_LABEL[KB.effectiveMode(t)] || '');
    }
  }

  function renderDock() {
    const dock = $('#dock');
    if (!dock) return;
    if (isCompact()) {
      dock.style.display = 'none';
      return;
    }
    const timer = KB.state().timer;
    if (timer) {
      const m = KB.timerElapsedMin();
      dock.innerHTML =
        '<div><div class="clock" id="clock">' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + '</div>' +
        '<div class="lbl">' + (timer.mode === 'solo' ? '独立做题' : '看课/查资料') + '</div></div>' +
        '<div class="grow"></div>' +
        '<button class="primary" data-act="stop-timer">结束</button>' +
        '<button class="ghost mini" data-act="cancel-timer">放弃</button>';
      if (KB.writeFolder && KB.state().config.autoWriteMemory) KB.writeFolder(true);
    } else {
      dock.innerHTML =
        '<div><div class="clock" id="clock">00:00</div><div class="lbl">计时不计分</div></div>' +
        '<div class="grow"></div>' +
        '<button data-act="timer" data-mode="solo">独立做题</button>' +
        '<button data-act="timer" data-mode="study">看课</button>' +
        '<button class="ghost mini" data-act="log">记一笔</button>';
    }
  }

  function tick() {
    const timer = KB.state().timer;
    const clock = $('#clock');
    if (!clock) return;
    if (timer) {
      const m = KB.timerElapsedMin();
      clock.textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    }
  }

  /* ---------- 弹窗：记一笔 / 记错题 / 任务 ---------- */
  function logModal(prefill) {
    const t = today();
    const tasks = KB.tasksFor(t);
    const options = '<option value="">不关联任务</option>' +
      tasks.map((x) => '<option value="' + x.id + '">' + esc(x.material + ' ' + x.quantity) + '</option>').join('');
    openModal(
      '记一笔',
      '只记录，不评分。',
      '<div class="form-row"><div class="field"><label>分钟</label><input id="l-min" type="number" min="1" value="' + ((prefill && prefill.minutes) || 25) + '"></div>' +
        '<div class="field"><label>类型</label><select id="l-mode"><option value="solo">独立做题</option><option value="study">看课/查资料</option></select></div></div>' +
        '<div class="field" style="margin-bottom:8px"><label>关联任务</label><select id="l-task">' + options + '</select></div>' +
        '<div class="field"><label>备注（可选）</label><input id="l-note" placeholder="状态、卡住的地方…"></div>',
      (m) => {
        const min = Number($('#l-min', m).value) || 0;
        if (!min) return false;
        KB.addSession({
          minutes: min,
          mode: $('#l-mode', m).value,
          taskId: $('#l-task', m).value || null,
          subject: ($('#l-task', m).value && KB.taskById($('#l-task', m).value) || {}).subject || '',
          note: $('#l-note', m).value
        });
        render();
        toast('已记录 ' + min + ' 分钟');
      },
      '记录'
    );
  }

  function mistakeModal() {
    let cause = 'calc';
    const mask = openModal(
      '记一道错题',
      '四类错因必须选一个，这是以后统计的锚点。',
      '<div class="field" style="margin-bottom:10px"><label>来源</label><input id="k-src" placeholder="880 P32 第 7 题"></div>' +
        '<div class="field" style="margin-bottom:10px"><label>错因</label><div class="cause-chips" id="k-cause">' +
        Object.keys(KB.CAUSE)
          .map((k) => '<button class="chip' + (k === 'calc' ? ' on' : '') + '" data-cause="' + k + '">' + KB.CAUSE[k] + '</button>')
          .join('') +
        '</div></div>' +
        '<div class="field" style="margin-bottom:8px"><label>已写到哪一步</label><input id="k-step" placeholder="例如：已写出 f\u0027(x) 并代入 x=0"></div>' +
        '<div class="field" style="margin-bottom:8px"><label>卡点</label><input id="k-stuck" placeholder="例如：求导后化简分母卡住"></div>' +
        '<div class="field" style="margin-bottom:8px"><label>最小提示（看到的那一句）</label><input id="k-hint"></div>' +
        '<div class="field"><label><input type="checkbox" id="k-redo" style="width:auto;margin-right:6px">给提示后已独立重做</label></div>',
      (m) => {
        const src = $('#k-src', m).value.trim();
        if (!src) {
          toast('至少写个来源');
          return false;
        }
        KB.addMistake({
          subject: '',
          source: src,
          cause: cause,
          stepDone: $('#k-step', m).value,
          stuckAt: $('#k-stuck', m).value,
          hint: $('#k-hint', m).value,
          redoneSolo: $('#k-redo', m).checked,
          redoneAt: $('#k-redo', m).checked ? today() : null,
          note: ''
        });
        render();
        toast('错题已记录');
      },
      '记录'
    );
    mask.addEventListener('click', (e) => {
      const c = e.target.getAttribute('data-cause');
      if (!c) return;
      cause = c;
      mask.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b === e.target));
    });
  }

  function taskModal(dateKey, task) {
    const t = task || {};
    openModal(
      task ? '编辑任务' : '加一个任务',
      '四要素：材料 + 数量 + 时间盒 + 验收标准。缺一个就会变成“随便学学”。',
      '<div class="form-row"><div class="field"><label>材料</label><input id="t-mat" value="' + esc(t.material || '') + '" placeholder="880 基础篇 · 极限计算"></div>' +
        '<div class="field"><label>数量</label><input id="t-qty" value="' + esc(t.quantity || '') + '" placeholder="5—8 道"></div></div>' +
        '<div class="form-row three"><div class="field"><label>时间盒（分钟）</label><input id="t-tb" type="number" value="' + (t.timebox || 30) + '"></div>' +
        '<div class="field"><label>类型</label><select id="t-kind"><option value="solo"' + (t.kind === 'solo' ? ' selected' : '') + '>独立做题</option><option value="study"' + (t.kind === 'study' ? ' selected' : '') + '>看课/查资料</option></select></div>' +
        '<div class="field"><label>层级</label><select id="t-tier"><option value="core"' + (t.tier === 'core' ? ' selected' : '') + '>核心</option><option value="light"' + (t.tier === 'light' ? ' selected' : '') + '>轻量</option></select></div></div>' +
        '<div class="field" style="margin-bottom:8px"><label>验收标准</label><input id="t-acc" value="' + esc(t.acceptance || '') + '" placeholder="超时看答案 → 标记 → 遮答案重做"></div>' +
        '<div class="field"><label>科目</label><select id="t-sub">' +
        Object.keys(KB.SUBJECT_LABEL)
          .map((k) => '<option value="' + k + '"' + (t.subject === k ? ' selected' : '') + '>' + KB.SUBJECT_LABEL[k] + '</option>')
          .join('') +
        '</select></div>',
      (m) => {
        const mat = $('#t-mat', m).value.trim();
        if (!mat) {
          toast('材料不能空');
          return false;
        }
        const data = {
          material: mat,
          quantity: $('#t-qty', m).value.trim(),
          timebox: Number($('#t-tb', m).value) || 30,
          acceptance: $('#t-acc', m).value.trim(),
          kind: $('#t-kind', m).value,
          tier: $('#t-tier', m).value,
          subject: $('#t-sub', m).value,
          day: dateKey
        };
        if (task) KB.updateTask(task.id, data);
        else KB.addTask(data);
        render();
        toast('已保存');
      },
      '保存'
    );
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-act]');
    if (!target) return;
    const act = target.getAttribute('data-act');
    const id = target.getAttribute('data-id');

    switch (act) {
      case 'tab':
        e.preventDefault();
        route = target.getAttribute('data-tab') || 'board';
        if (route === 'plan') planWid = KB.weekId(today());
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'mode': {
        const m = KB.setMode(today(), target.getAttribute('data-m'));
        render();
        toast(m ? '已切换为「' + KB.MODE_LABEL[m] + '」' : '已取消手动模式');
        break;
      }
      case 'toggle-task':
        KB.toggleTask(id);
        render();
        break;
      case 'timer':
        startTimer(target.getAttribute('data-mode') || 'solo');
        break;
      case 'stop-timer':
        stopTimer();
        break;
      case 'cancel-timer':
        KB.cancelTimer();
        render();
        toast('本次计时已放弃');
        break;
      case 'log':
        logModal();
        break;
      case 'mistake':
        mistakeModal();
        break;
      case 'min': {
        KB.markMin(target.getAttribute('data-w'));
        render();
        break;
      }
      case 'finish': {
        KB.markMin((KB.state().config.minLine.options || [])[0] ? KB.state().config.minLine.options[0].subject : 'math');
        render();
        toast('今天到此为止，够了。');
        break;
      }
      case 'dismiss-restart': {
        const ds = KB.dayState(today(), true);
        ds.dismissRestart = true;
        KB.save();
        render();
        break;
      }
      case 'restart-go': {
        KB.setMode(today(), 'min');
        render();
        toast('只做最低线，做完就结束');
        break;
      }
      case 'cycle-day': {
        const d = target.getAttribute('data-date');
        const order = ['core', 'light', 'buffer', 'rest', 'sick', ''];
        const cur = KB.getWeek(planWid, true).days[d] || '';
        const idx = order.indexOf(cur);
        const next = order[(idx + 1) % order.length];
        if (next) KB.setWeekDay(planWid, d, next);
        else {
          delete KB.getWeek(planWid, true).days[d];
          KB.save();
        }
        render();
        break;
      }
      case 'week-prev':
      case 'week-next': {
        const range = KB.weekRange(planWid);
        const base = act === 'week-prev' ? range[0] : range[1];
        planWid = KB.weekId(KB.addDays(base, act === 'week-prev' ? -3 : 3));
        render();
        break;
      }
      case 'week-now':
        planWid = KB.weekId(today());
        render();
        break;
      case 'save-week': {
        const w = KB.getWeek(planWid, true);
        w.theme = $('#week-theme').value;
        KB.save();
        toast('主题已保存');
        render();
        break;
      }
      case 'add-task':
        taskModal(target.getAttribute('data-date'));
        break;
      case 'edit-task':
        taskModal(KB.taskById(id).day, KB.taskById(id));
        break;
      case 'del-task':
        KB.removeTask(id);
        render();
        toast('已删除');
        break;
      case 'log-tab':
        logTab = target.getAttribute('data-tab');
        render();
        break;
      case 'save-profile': {
        const p = KB.state().config.profile;
        p.examYear = Number($('#p-year').value) || p.examYear;
        p.major = $('#p-major').value;
        p.rhythm = $('#p-rhythm').value;
        p.principle = $('#p-principle').value;
        KB.save();
        toast('画像已保存');
        break;
      }
      case 'save-minline': {
        const ml = KB.state().config.minLine;
        ml.options[0].text = $('#ml-1').value;
        ml.options[1].text = $('#ml-2').value;
        KB.save();
        toast('最低线已保存');
        break;
      }
      case 'copy-memory':
        KB.copyMemory();
        break;
      case 'download-memory':
        KB.downloadMemory();
        break;
      case 'bind-folder':
        KB.bindFolder();
        break;
      case 'write-folder':
        KB.writeFolder();
        break;
      case 'export-json': {
        const data = KB.state();
        KB.downloadText('kaoyan-board-data.json', JSON.stringify(data, null, 2));
        toast('已导出 JSON');
        break;
      }
      case 'import-json': {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json';
        inp.onchange = () => {
          const f = inp.files[0];
          if (!f) return;
          const fr = new FileReader();
          fr.onload = () => {
            try {
              const data = JSON.parse(fr.result);
              if (!data.config || !data.stages) throw new Error('格式不对');
              KB.replaceState(data);
              render();
              toast('导入成功');
            } catch (err) {
              toast('导入失败：' + err.message);
            }
          };
          fr.readAsText(f);
        };
        inp.click();
        break;
      }
      case 'reset': {
        openModal('清空重来', '这会清掉本机所有记录，阶段模板会恢复成初始状态。', '<div class="muted">建议先导出 JSON 备份。</div>', () => {
          KB.replaceState(KB.defaultState());
          render();
          toast('已重置');
        }, '确认清空');
        break;
      }
      case 'open-compact':
        window.open(location.pathname + '?c=1', 'kb-compact', 'width=400,height=560');
        break;
      case 'save-sync': {
        if (KB.sync) {
          KB.sync.setCfg({ token: $('#s-token').value.trim(), gistId: $('#s-gist').value.trim() });
          toast('同步配置已保存');
        }
        break;
      }
      case 'gist-push':
        if (KB.sync) KB.sync.pushUI();
        break;
      case 'gist-pull':
        if (KB.sync) KB.sync.pullUI();
        break;
      case 'ai-send':
        aiSend();
        break;
      case 'ai-quick':
        aiDraft = target.getAttribute('data-q') || '';
        aiSend(aiDraft);
        break;
      case 'ai-tab':
        route = 'ai';
        render();
        break;
      case 'ai-clear':
        KB.ai.clearMessages();
        render();
        toast('对话已清空');
        break;
      case 'copy-context':
        copyContext();
        break;
      case 'apply-actions': {
        const idx = Number(target.getAttribute('data-i'));
        const list = KB.ai.messages();
        const msg = list[idx];
        if (!msg) break;
        const n = KB.ai.applyActions(KB.ai.parseActions(msg.content));
        msg.applied = true;
        KB.save();
        render();
        toast(n ? '已应用 ' + n + ' 项改动' : '没有可应用的改动');
        break;
      }
      case 'dismiss-banner':
        banner = null;
        render();
        break;
      case 'ai-save':
        KB.ai.saveCfg({ baseURL: $('#ai-url').value.trim(), model: $('#ai-model').value.trim() });
        KB.ai.setKey($('#ai-key').value.trim());
        render();
        toast('AI 设置已保存');
        break;
      case 'ai-test': {
        const btn = target;
        btn.disabled = true;
        btn.textContent = '测试中…';
        KB.ai
          .send('只回两个字：在的', () => {})
          .then((r) => {
            btn.disabled = false;
            btn.textContent = '测试连接';
            toast(r.ok ? '连接正常' : r.error);
            render();
          });
        break;
      }
      case 'remind-save':
        KB.remind.setCfg({ enabled: true, time: $('#rm-time').value || '20:30', fired: '' });
        render();
        toast('提醒已开启');
        break;
      case 'remind-off':
        KB.remind.setCfg({ enabled: false });
        render();
        toast('提醒已关闭');
        break;
      case 'remind-perm':
        KB.remind.ask().then((p) => {
          render();
          toast(p === 'granted' ? '系统通知已允许' : '没拿到通知权限，页面内仍会提示');
        });
        break;
      case 'remind-test':
        KB.remind.test();
        break;
      default:
        break;
    }
  });

  /* 聊天输入框：保留草稿、回车发送 */
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'ai-input') aiDraft = e.target.value;
  });
  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.id === 'ai-input' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      aiDraft = e.target.value;
      aiSend();
    }
  });

  /* 状态变化后自动写 memory 文件夹（如果用户开启并已绑定） */
  KB.onChange = () => {
    if (KB.state().config.autoWriteMemory && KB.hasFolder()) KB.writeFolder(true);
    if (KB.sync && KB.sync.autoPush) KB.sync.autoPush();
  };

  /* ---------- 启动 ---------- */
  KB.reRender = render;
  KB.pushReminder = (text) => {
    banner = text;
    render();
  };

  function boot() {
    const q = new URLSearchParams(location.search);
    if (q.get('c') === '1') document.body.classList.add('compact');
    if (['plan', 'log', 'settings', 'ai'].indexOf(q.get('tab')) >= 0) route = q.get('tab');
    render();
    setInterval(tick, 1000);
    // 有静默变更（例如从 gist 拉取）时刷新
    window.addEventListener('storage', (e) => {
      if (e.key === 'kb.state.v1') location.reload();
    });
    checkVersion();
  }

  function checkVersion() {
    if (location.protocol === 'file:') return;
    fetch('version.json?t=' + Date.now())
      .then((r) => r.json())
      .then((v) => {
        if (v && v.version && window.APP_VERSION && v.version !== window.APP_VERSION) {
          const bar = document.createElement('div');
          bar.className = 'restart';
          bar.style.position = 'fixed';
          bar.style.top = '12px';
          bar.style.left = '50%';
          bar.style.transform = 'translateX(-50%)';
          bar.style.zIndex = 90;
          bar.innerHTML = '<div class="txt">有新版本</div><button class="mini" onclick="location.reload(true)">刷新</button>';
          document.body.appendChild(bar);
        }
      })
      .catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
