/* 提醒：本地定时，页面开着才生效；只提醒最低线，不制造压迫 */
(function () {
  const KB = window.KB;
  const KEY = 'kb.remind.v1';
  const pad = (n) => String(n).padStart(2, '0');

  function cfg() {
    try {
      return Object.assign({ enabled: false, time: '20:30', fired: '' }, JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch (e) {
      return { enabled: false, time: '20:30', fired: '' };
    }
  }
  function setCfg(o) {
    localStorage.setItem(KEY, JSON.stringify(Object.assign(cfg(), o)));
  }
  function permission() {
    return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  }
  async function ask() {
    if (typeof Notification === 'undefined') {
      KB.toast && KB.toast('这个浏览器不支持系统通知，页面内仍会提示');
      return 'unsupported';
    }
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  }
  function notify(title, body) {
    if (permission() === 'granted') {
      try {
        new Notification(title, { body: body, tag: 'kb-remind', silent: false });
      } catch (e) {}
    }
    if (KB.pushReminder) KB.pushReminder(body);
  }

  function check() {
    const c = cfg();
    if (!c.enabled) return;
    const now = new Date();
    const t = KB.today();
    if (c.fired === t) return;
    const hhmm = pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (hhmm < c.time) return;

    const mode = KB.effectiveMode(t);
    if (mode === 'rest') {
      setCfg({ fired: t });
      return;
    }
    const ds = KB.dayState(t, false);
    const done =
      ds.minDone ||
      KB.minutesOn(t) > 0 ||
      KB.tasksFor(t).some((x) => x.status === 'done');
    if (done) {
      setCfg({ fired: t });
      return;
    }

    let body = '今天最低线还空着。做 20 分钟就算接上，不做也行。';
    if (now.getDay() === 0) body = '周日晚了，花 10 分钟把下周的核心日点一下？';
    notify('弹性看板', body);
    setCfg({ fired: t });
  }

  function test() {
    notify('弹性看板', '这是一条测试提醒。到点只会提醒最低线，不会催补债。');
  }

  KB.remind = { cfg, setCfg, permission, ask, check, test };

  setInterval(check, 30000);
  setTimeout(check, 4000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
})();
