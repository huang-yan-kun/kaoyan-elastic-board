/* 可选云同步：把整份数据存进一个私有 Gist，手机和电脑共用 */
(function () {
  const KB = window.KB;
  const KEY = 'kb.sync.v1';
  const FILE = 'kb-data.json';
  let timer = null;
  let busy = false;

  function cfg() {
    try {
      return Object.assign({ token: '', gistId: '', auto: true }, JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch (e) {
      return { token: '', gistId: '', auto: true };
    }
  }
  function setCfg(o) {
    localStorage.setItem(KEY, JSON.stringify(Object.assign(cfg(), o)));
  }
  function ready() {
    const c = cfg();
    return !!(c.token && c.gistId);
  }
  function say(msg) {
    if (KB.toast) KB.toast(msg);
    else console.log(msg);
  }

  async function push(quiet) {
    const c = cfg();
    if (!ready()) {
      say('还没填 Token 和 Gist ID');
      return false;
    }
    busy = true;
    try {
      const res = await fetch('https://api.github.com/gists/' + c.gistId, {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer ' + c.token,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(KB.state()) } } })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      if (!quiet) say('已上传到 Gist');
      return true;
    } catch (e) {
      say('上传失败：' + e.message);
      return false;
    } finally {
      busy = false;
    }
  }

  async function pull(quiet) {
    const c = cfg();
    if (!ready()) {
      say('还没填 Token 和 Gist ID');
      return false;
    }
    try {
      const res = await fetch('https://api.github.com/gists/' + c.gistId, {
        headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const g = await res.json();
      const f = g.files && g.files[FILE];
      if (!f) {
        say('Gist 里没有 ' + FILE);
        return false;
      }
      const remote = JSON.parse(f.content);
      if (!remote.config) throw new Error('数据格式不对');
      if (!quiet) {
        const go = window.confirm('用云端数据覆盖本机数据？本机会被替换。');
        if (!go) return false;
      }
      KB.replaceState(remote);
      if (KB.reRender) KB.reRender();
      say('已拉取云端数据，刷新看看');
      setTimeout(() => location.reload(), 600);
      return true;
    } catch (e) {
      say('拉取失败：' + e.message);
      return false;
    }
  }

  function autoPush() {
    const c = cfg();
    if (!c.auto || !ready() || busy) return;
    clearTimeout(timer);
    timer = setTimeout(() => push(true), 6000);
  }

  KB.sync = {
    cfg: cfg,
    setCfg: setCfg,
    pushUI: () => push(false),
    pullUI: () => pull(false),
    autoPush: autoPush
  };

  // 启动时如果配了同步，静默拉一次云端最新数据
  if (ready()) {
    setTimeout(() => {
      const c = cfg();
      fetch('https://api.github.com/gists/' + c.gistId, {
        headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' }
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((g) => {
          const f = g && g.files && g.files[FILE];
          if (!f) return;
          const remote = JSON.parse(f.content);
          if (remote && remote.config && remote.updatedAt > KB.state().updatedAt + 2000) {
            KB.replaceState(remote);
            location.reload();
          }
        })
        .catch(() => {});
    }, 800);
  }
})();
