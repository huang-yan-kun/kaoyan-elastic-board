/* memory 导出：生成 profile.md / memory.md，供 dsh 记忆插件读取或手动粘贴 */
(function () {
  const KB = window.KB;
  const L = KB.MODE_LABEL;
  const C = KB.CAUSE;
  const S = KB.SUBJECT_LABEL;

  function fmtTask(t) {
    return (
      (t.material || '') +
      ' ' +
      (t.quantity || '') +
      '｜限时 ' +
      (t.timebox || '?') +
      'min｜' +
      (t.acceptance || '')
    );
  }

  function profileMd() {
    const st = KB.state();
    const stage = KB.activeStage();
    const p = st.config.profile || {};
    const out = [];
    out.push('# 考研学习画像（' + (p.examYear || 2028) + ' 届 · ' + (p.major || '408') + '）');
    out.push('');
    out.push('## 画像');
    out.push('- 数学：高数 / 线代 / 概率论；专业课：' + (p.major || '408'));
    out.push('- 节奏：' + (p.rhythm || ''));
    out.push('- 原则：' + (p.principle || ''));
    out.push('- 沟通偏好：只陈述事实与下一步，不评价、不施压');
    out.push('');
    if (stage) {
      out.push('## 当前阶段');
      out.push('**' + stage.name + '**（' + stage.start + ' → ' + stage.end + '）');
      out.push('目标：' + stage.headline);
      (stage.bullets || []).forEach((b) => out.push('- ' + b));
      out.push('');
    }
    (st.alwaysOn || []).forEach((a) => out.push('- 常驻｜' + (S[a.subject] || a.subject) + '：' + a.text));
    return out.join('\n') + '\n';
  }

  function memoryMd() {
    const st = KB.state();
    const t = KB.today();
    const stage = KB.activeStage();
    const wid = KB.weekId(t);
    const range = KB.weekRange(wid);
    const week = KB.getWeek(wid, false);
    const ds = KB.dayState(t, false);
    const mode = KB.effectiveMode(t);
    const out = [];

    out.push(profileMd().trim());
    out.push('');

    // 本周
    out.push('## 本周（' + wid + ' · ' + KB.md(range[0]) + ' → ' + KB.md(range[1]) + '）');
    if (week && week.theme) out.push('主题：' + week.theme);
    const groups = { core: [], light: [], buffer: [], rest: [], sick: [] };
    for (let i = 0; i < 7; i++) {
      const d = KB.addDays(range[0], i);
      const type = (week && week.days[d]) || null;
      if (!type) continue;
      groups[type] = groups[type] || [];
      groups[type].push(KB.md(d));
    }
    const nm = { core: '核心日', light: '轻量日', buffer: '缓冲', rest: '休息', sick: '生病' };
    Object.keys(nm).forEach((k) => {
      if (groups[k] && groups[k].length) out.push('- ' + nm[k] + '：' + groups[k].join(' / '));
    });
    out.push('');
    const tasks = KB.tasksOfWeek(wid).sort((a, b) => a.day.localeCompare(b.day));
    if (tasks.length) {
      tasks.forEach((tk) => {
        out.push('- [' + (tk.status === 'done' ? 'x' : ' ') + '] ' + KB.md(tk.day) + ' ' + fmtTask(tk));
      });
    } else {
      out.push('- 本周未排任务');
    }
    out.push('');

    // 今日
    const min = st.config.minLine || { options: [] };
    const minTxt = (min.options || []).map((o) => o.text).join(' / ');
    const todayMin = KB.minutesOn(t);
    out.push('## 今日');
    out.push(
      t +
        '｜' +
        (L[mode] || mode) +
        '｜学习 ' +
        todayMin +
        'min｜最低线：' +
        (ds.minDone ? (ds.minWhich ? S[ds.minWhich] || ds.minWhich : '已完成') : '未记录')
    );
    if (ds.note) out.push('备注：' + ds.note);
    out.push('');

    // 错因
    const cs = KB.causeStats(14);
    out.push('## 最近错因（近 14 天）');
    out.push(Object.keys(C).map((k) => C[k] + ' ' + cs[k]).join('｜'));
    const ms = KB.recentMistakes(5);
    if (ms.length) {
      ms.forEach((m) => {
        out.push(
          '- ' +
            KB.md(m.date) +
            ' ' +
            (m.source || '') +
            ' [' +
            (C[m.cause] || m.cause) +
            '] ' +
            (m.stuckAt || '') +
            ' → ' +
            (m.redoneSolo ? '已独立重做' : '未重做')
        );
      });
    }
    out.push('');

    // 最低线执行
    const ms14 = KB.minStats(14);
    out.push('## 最低线执行（近 14 天）');
    out.push('触发 ' + ms14.triggered + ' 天｜完成 ' + ms14.done + ' 天（仅记录，不评价）');
    out.push('');
    out.push('## 最低线定义');
    (min.options || []).forEach((o, i) => out.push('- ' + (i + 1) + '. ' + o.text));
    if (min.mode === 'either') out.push('- 状态极差可二选一');

    return out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
  }

  function toast(msg) {
    if (KB.toast) KB.toast(msg);
    else console.log(msg);
  }

  function copyMemory() {
    const text = memoryMd();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => toast('memory.md 已复制'));
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast('memory.md 已复制');
    return Promise.resolve();
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  function downloadMemory() {
    download('memory.md', memoryMd());
    download('profile.md', profileMd());
    toast('已下载 memory.md / profile.md');
  }

  /* 绑定本地文件夹（Edge / Chrome），绑定后每次改动自动写入 */
  let dirHandle = null;
  async function bindFolder() {
    if (!window.showDirectoryPicker) {
      toast('当前浏览器不支持直接写文件夹，请用「下载」或「复制」');
      return;
    }
    try {
      dirHandle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'kb-memory' });
      const st = KB.state();
      st.config.memoryFolder = dirHandle.name;
      st.config.autoWriteMemory = true;
      KB.save(true);
      await writeFolder(true);
      toast('已绑定：' + dirHandle.name + '，之后每次改动自动写入');
    } catch (e) {
      if (e && e.name !== 'AbortError') toast('绑定失败：' + e.message);
    }
  }
  async function writeFolder(silent) {
    if (!dirHandle) {
      if (!silent) toast('还没绑定文件夹');
      return false;
    }
    try {
      const mem = await dirHandle.getFileHandle('memory.md', { create: true });
      const w1 = await mem.createWritable();
      await w1.write(memoryMd());
      await w1.close();
      const pro = await dirHandle.getFileHandle('profile.md', { create: true });
      const w2 = await pro.createWritable();
      await w2.write(profileMd());
      await w2.close();
      KB.state().config.memoryFolder = dirHandle.name;
      if (!silent) toast('已写入 memory.md / profile.md');
      return true;
    } catch (e) {
      if (!silent) toast('写入失败：' + e.message);
      return false;
    }
  }

  KB.memoryMd = memoryMd;
  KB.profileMd = profileMd;
  KB.copyMemory = copyMemory;
  KB.downloadMemory = downloadMemory;
  KB.bindFolder = bindFolder;
  KB.writeFolder = writeFolder;
  KB.hasFolder = () => !!dirHandle;
  KB.downloadText = download;
})();
