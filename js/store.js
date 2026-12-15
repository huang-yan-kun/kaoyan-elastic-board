/* 数据层：状态读写、日期与周派生、统计、改动记录 */
(function () {
  const KB = (window.KB = window.KB || {});
  const KEY = 'kb.state.v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- 日期 ---------- */
  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseISO(s) {
    const p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function fmtISO(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(s, n) {
    const d = parseISO(s);
    d.setDate(d.getDate() + n);
    return fmtISO(d);
  }
  function weekStart(s) {
    const d = parseISO(s);
    const w = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - w);
    return fmtISO(d);
  }
  function weekId(s) {
    const d = parseISO(s);
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 3);
    const first = new Date(t.getFullYear(), 0, 4);
    first.setDate(first.getDate() - ((first.getDay() + 6) % 7) + 3);
    const wk = 1 + Math.round((t - first) / (7 * 864e5));
    return t.getFullYear() + '-W' + pad(wk);
  }
  function weekRange(wid) {
    const y = Number(wid.split('-W')[0]);
    const w = Number(wid.split('-W')[1]);
    const jan4 = new Date(y, 0, 4);
    const mon1 = new Date(y, 0, 4 - ((jan4.getDay() + 6) % 7));
    mon1.setDate(mon1.getDate() + (w - 1) * 7);
    return [fmtISO(mon1), fmtISO(new Date(mon1.getFullYear(), mon1.getMonth(), mon1.getDate() + 6))];
  }
  function daysBetween(a, b) {
    return Math.round((parseISO(b) - parseISO(a)) / 864e5);
  }
  const WD = ['一', '二', '三', '四', '五', '六', '日'];
  function weekdayCN(s) {
    return '周' + WD[(parseISO(s).getDay() + 6) % 7];
  }
  function md(s) {
    return Number(s.slice(5, 7)) + '-' + s.slice(8, 10);
  }
  function uk(d) {
    return md(d) + ' ' + weekdayCN(d);
  }
  function nowHM() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function uid(p) {
    return (p || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- 初始化 ---------- */
  function defaultState() {
    const t = todayISO();
    const ws = weekStart(t);
    const wid = weekId(ws);
    const s = {
      v: 1,
      updatedAt: Date.now(),
      config: {
        profile: {
          examYear: 2028,
          major: '408',
          rhythm: '正常 3—4 小时/天，每周 3—4 天；有缓冲日、临时全押、休息日',
          principle: '不锁屏、不打卡惩罚、不生成补债清单；状态差只做最低线'
        },
        minLine: {
          mode: 'either',
          options: [
            { subject: 'math', text: '数学计算 5 道 或 20—30 分钟' },
            { subject: 'eng', text: '英语单词 20 分钟' }
          ]
        },
        theme: 'auto',
        autoWriteMemory: false,
        memoryFolder: ''
      },
      stages: clone(window.KB_SEED.STAGES),
      alwaysOn: clone(window.KB_SEED.ALWAYS_ON),
      weeks: {},
      tasks: [],
      days: {},
      sessions: [],
      mistakes: [],
      timer: null
    };
    const wk = { weekId: wid, theme: '高数一轮收尾 · 例题重做 + 880', days: {} };
    for (let i = 0; i < 7; i++) wk.days[addDays(ws, i)] = window.KB_SEED.WEEK_PATTERN[i];
    s.weeks[wid] = wk;
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      const type = wk.days[d];
      if (type !== 'core' && type !== 'light') continue;
      window.KB_SEED.TASK_TEMPLATES[type].forEach((tpl) => {
        s.tasks.push(
          Object.assign({ id: uid('t'), weekId: wid, day: d, tier: type, status: 'todo', spentMin: 0, doneAt: null }, clone(tpl))
        );
      });
    }
    return s;
  }

  let state = null;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? JSON.parse(raw) : null;
  } catch (e) {
    state = null;
  }
  if (!state || !state.config) state = defaultState();

  function save(silent) {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('保存失败', e);
    }
    if (!silent && KB.onChange) KB.onChange();
  }
  function replaceState(next) {
    state = next;
    save();
  }

  /* ---------- 查询 ---------- */
  function activeStage() {
    const t = todayISO();
    const list = state.stages || [];
    let cur = list.find((s) => s.status === 'active');
    if (cur) return cur;
    cur = list.find((s) => s.start <= t && t <= s.end);
    if (cur) return cur;
    cur = list.filter((s) => s.start > t).sort((a, b) => a.start.localeCompare(b.start))[0];
    return cur || list[list.length - 1] || null;
  }
  function stageLeft(s) {
    if (!s) return 0;
    return Math.max(0, daysBetween(todayISO(), s.end));
  }
  function getWeek(wid, create) {
    if (!state.weeks[wid]) {
      if (!create) return null;
      state.weeks[wid] = { weekId: wid, theme: '', days: {} };
    }
    return state.weeks[wid];
  }
  function weekTypeOf(date) {
    const w = getWeek(weekId(date), false);
    return (w && w.days[date]) || null;
  }
  function dayState(date, create) {
    if (!state.days[date]) {
      if (!create) return { date: date, mode: null, minDone: false, minWhich: null, note: '', dismissRestart: false };
      state.days[date] = { date: date, mode: null, minDone: false, minWhich: null, note: '', dismissRestart: false };
    }
    return state.days[date];
  }
  function effectiveMode(date) {
    const ds = dayState(date, false);
    return ds.mode || weekTypeOf(date) || 'unplanned';
  }
  function tasksFor(date) {
    return state.tasks.filter((t) => t.day === date).sort((a, b) => (a.tier === 'core' ? -1 : 1) - (b.tier === 'core' ? -1 : 1));
  }
  function tasksOfWeek(wid) {
    return state.tasks.filter((t) => t.weekId === wid);
  }
  function taskById(id) {
    return state.tasks.find((t) => t.id === id) || null;
  }
  function sessionsFor(date) {
    return state.sessions.filter((s) => s.date === date).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  }
  function minutesOn(date) {
    return sessionsFor(date).reduce((n, s) => n + (s.minutes || 0), 0);
  }
  function lastActiveDate() {
    const list = [];
    state.sessions.forEach((s) => list.push(s.date));
    state.mistakes.forEach((m) => list.push(m.date));
    state.tasks.forEach((t) => t.doneAt && list.push(t.date));
    Object.keys(state.days).forEach((d) => {
      const ds = state.days[d];
      if (ds.minDone) list.push(d);
    });
    const past = list.filter((d) => d <= todayISO()).sort();
    return past.length ? past[past.length - 1] : null;
  }
  function gapDays() {
    const last = lastActiveDate();
    if (!last) return null;
    return daysBetween(last, todayISO());
  }
  function weekCounts(wid) {
    const w = getWeek(wid, false);
    const c = { core: 0, light: 0, buffer: 0, rest: 0, sick: 0 };
    if (w) Object.values(w.days).forEach((v) => (c[v] = (c[v] || 0) + 1));
    return c;
  }

  /* ---------- 修改 ---------- */
  function setMode(date, mode) {
    const ds = dayState(date, true);
    ds.mode = ds.mode === mode ? null : mode;
    ds.modeAt = new Date().toISOString();
    save();
    return ds.mode;
  }
  function setWeekDay(wid, date, type) {
    const w = getWeek(wid, true);
    w.days[date] = type;
    save();
  }
  function toggleTask(id) {
    const t = taskById(id);
    if (!t) return;
    if (t.status === 'done') {
      t.status = 'todo';
      t.doneAt = null;
    } else {
      t.status = 'done';
      t.doneAt = new Date().toISOString();
    }
    save();
  }
  function addTask(data) {
    const t = Object.assign(
      { id: uid('t'), weekId: weekId(data.day), tier: 'core', status: 'todo', spentMin: 0, doneAt: null, kind: 'solo' },
      data
    );
    state.tasks.push(t);
    save();
    return t;
  }
  function updateTask(id, data) {
    const t = taskById(id);
    if (!t) return;
    Object.assign(t, data);
    if (data.day) t.weekId = weekId(data.day);
    save();
  }
  function removeTask(id) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    save();
  }
  function addSession(s) {
    const item = Object.assign({ id: uid('s'), date: todayISO() }, s);
    state.sessions.push(item);
    if (s.taskId) {
      const t = taskById(s.taskId);
      if (t) t.spentMin = (t.spentMin || 0) + (s.minutes || 0);
    }
    save();
    return item;
  }
  function removeSession(id) {
    state.sessions = state.sessions.filter((s) => s.id !== id);
    save();
  }
  function addMistake(m) {
    const item = Object.assign({ id: uid('m'), date: todayISO() }, m);
    state.mistakes.push(item);
    save();
    return item;
  }
  function markMin(which) {
    const ds = dayState(todayISO(), true);
    if (ds.minDone && (!which || ds.minWhich === which)) {
      ds.minDone = false;
      ds.minWhich = null;
    } else {
      ds.minDone = true;
      ds.minWhich = which || null;
    }
    save();
  }
  function markTaskStatus(id, status) {
    const t = taskById(id);
    if (!t) return;
    t.status = status;
    if (status === 'done') t.doneAt = new Date().toISOString();
    save();
  }

  /* ---------- 计时器 ---------- */
  function startTimer(mode, taskId, note) {
    state.timer = { startTs: Date.now(), mode: mode || 'solo', taskId: taskId || null, note: note || '' };
    save();
  }
  function stopTimer() {
    const t = state.timer;
    if (!t) return null;
    const minutes = Math.max(1, Math.round((Date.now() - t.startTs) / 60000));
    const item = addSession({ minutes: minutes, mode: t.mode, taskId: t.taskId, subject: (taskById(t.taskId) || {}).subject || '', note: t.note, start: hmOf(t.startTs), end: nowHM() });
    state.timer = null;
    save();
    return item;
  }
  function hmOf(ts) {
    const d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function cancelTimer() {
    state.timer = null;
    save();
  }
  function timerElapsedMin() {
    return state.timer ? Math.floor((Date.now() - state.timer.startTs) / 60000) : 0;
  }

  /* ---------- 统计 ---------- */
  const CAUSE = {
    calc: '计算失误',
    concept: '概念不清',
    method: '方法不当',
    reading: '审题偏差'
  };
  const MODE_LABEL = {
    core: '正常日',
    light: '轻量日',
    min: '最低线',
    rest: '纯休息',
    push: '临时全押',
    buffer: '缓冲',
    sick: '生病',
    unplanned: '未排'
  };
  const TIER_LABEL = { core: '核心', light: '轻量', min: '最低线' };
  const SUBJECT_LABEL = {
    'math.gs': '高数',
    'math.la': '线代',
    'math.prob': '概率',
    math: '数学',
    408: '408',
    eng: '英语',
    other: '其他'
  };

  function causeStats(nDays) {
    const from = addDays(todayISO(), -(nDays - 1));
    const c = { calc: 0, concept: 0, method: 0, reading: 0 };
    state.mistakes.forEach((m) => {
      if (m.date >= from && c[m.cause] !== undefined) c[m.cause]++;
    });
    return c;
  }
  function minStats(nDays) {
    const from = addDays(todayISO(), -(nDays - 1));
    let triggered = 0;
    let done = 0;
    Object.keys(state.days).forEach((d) => {
      if (d < from || d > todayISO()) return;
      const ds = state.days[d];
      const mode = ds.mode || weekTypeOf(d);
      if (mode === 'min' || (ds.minDone && mode !== 'rest')) {
        triggered++;
        if (ds.minDone) done++;
      }
    });
    return { triggered: triggered, done: done };
  }
  function recentMistakes(n) {
    return state.mistakes.slice().sort((a, b) => (b.date + (b.id || '')).localeCompare(a.date + (a.id || ''))).slice(0, n);
  }
  function sessionsInRange(nDays) {
    const from = addDays(todayISO(), -(nDays - 1));
    return state.sessions.filter((s) => s.date >= from && s.date <= todayISO());
  }
  function subjectMinutes(nDays) {
    const map = {};
    sessionsInRange(nDays).forEach((s) => {
      const k = s.subject || 'other';
      map[k] = (map[k] || 0) + (s.minutes || 0);
    });
    return map;
  }

  KB.state = () => state;
  KB.today = todayISO;
  KB.addDays = addDays;
  KB.weekStart = weekStart;
  KB.weekId = weekId;
  KB.weekRange = weekRange;
  KB.weekdayCN = weekdayCN;
  KB.md = md;
  KB.uk = uk;
  KB.daysBetween = daysBetween;
  KB.uid = uid;
  KB.nowHM = nowHM;
  KB.hmOf = hmOf;
  KB.save = save;
  KB.replaceState = replaceState;
  KB.defaultState = defaultState;
  KB.activeStage = activeStage;
  KB.stageLeft = stageLeft;
  KB.getWeek = getWeek;
  KB.weekTypeOf = weekTypeOf;
  KB.dayState = dayState;
  KB.effectiveMode = effectiveMode;
  KB.tasksFor = tasksFor;
  KB.tasksOfWeek = tasksOfWeek;
  KB.taskById = taskById;
  KB.sessionsFor = sessionsFor;
  KB.minutesOn = minutesOn;
  KB.weekCounts = weekCounts;
  KB.lastActiveDate = lastActiveDate;
  KB.gapDays = gapDays;
  KB.setMode = setMode;
  KB.setWeekDay = setWeekDay;
  KB.toggleTask = toggleTask;
  KB.addTask = addTask;
  KB.updateTask = updateTask;
  KB.removeTask = removeTask;
  KB.addSession = addSession;
  KB.removeSession = removeSession;
  KB.addMistake = addMistake;
  KB.markMin = markMin;
  KB.markTaskStatus = markTaskStatus;
  KB.startTimer = startTimer;
  KB.stopTimer = stopTimer;
  KB.cancelTimer = cancelTimer;
  KB.timerElapsedMin = timerElapsedMin;
  KB.causeStats = causeStats;
  KB.minStats = minStats;
  KB.recentMistakes = recentMistakes;
  KB.sessionsInRange = sessionsInRange;
  KB.subjectMinutes = subjectMinutes;
  KB.CAUSE = CAUSE;
  KB.MODE_LABEL = MODE_LABEL;
  KB.TIER_LABEL = TIER_LABEL;
  KB.SUBJECT_LABEL = SUBJECT_LABEL;
})();
