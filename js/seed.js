/* 初始数据：阶段大目标、常驻任务、最低线、示例周计划 */
(function () {
  const STAGES = [
    {
      id: 's1',
      name: '本学期末',
      start: '2026-09-01',
      end: '2027-01-15',
      deadline: '2026-12-31',
      status: 'active',
      headline: '高数一轮收尾',
      metrics: [
        { key: 'lin', label: '李林 880 基础篇（高数）', done: 0, total: 12, unit: '章' },
        { key: 'ex', label: '20 节例题独立重做', done: 0, total: 20, unit: '节' },
        { key: 'c21', label: '21—24 节看课 + 配题', done: 0, total: 4, unit: '节' }
      ],
      bullets: [
        '20 节例题独立重做',
        '21—24 节看完 + 配题',
        '880 基础篇每章挑做 10—15 道',
        '错题能归因'
      ],
      subjects: ['math.gs'],
      note: '期末大作业与考试周不排学习，量前置到 12 月'
    },
    {
      id: 's2',
      name: '寒假',
      start: '2027-01-16',
      end: '2027-02-28',
      status: 'planned',
      headline: '线代基础（有效 20—25 天，预留过年）',
      bullets: ['线代按有效 20—25 天排', '预留过年与休息日', '高数每天 20—30 分钟滚动'],
      subjects: ['math.la', 'math.gs'],
      note: ''
    },
    {
      id: 's3',
      name: '下学期前半',
      start: '2027-03-01',
      end: '2027-04-30',
      status: 'planned',
      headline: '线代收尾 + 高数滚动',
      bullets: ['线代收尾', '高数每天滚动 20—30 分钟'],
      subjects: ['math.la', 'math.gs'],
      note: ''
    },
    {
      id: 's4',
      name: '下学期后半',
      start: '2027-05-01',
      end: '2027-07-05',
      status: 'planned',
      headline: '概率基础',
      bullets: ['概率基础过一轮', '高数线代滚动'],
      subjects: ['math.prob'],
      note: ''
    },
    {
      id: 's5',
      name: '暑假',
      start: '2027-07-06',
      end: '2027-08-31',
      status: 'planned',
      headline: '强化 / 二轮 + 真题起步',
      bullets: ['数学强化二轮', '真题起步', '408 强化'],
      subjects: ['math.gs', 'math.la', 'math.prob', '408'],
      note: ''
    },
    {
      id: 's6',
      name: '大四上',
      start: '2027-09-01',
      end: '2027-12-20',
      status: 'planned',
      headline: '真题套卷冲刺',
      bullets: ['真题套卷', '408 套卷', '英语作文与阅读保持'],
      subjects: ['math', '408', 'eng'],
      note: ''
    }
  ];

  const ALWAYS_ON = [
    { subject: '408', text: '跟学校课 + 每周 1—2 次考研选择题' },
    { subject: 'eng', text: '每天 30—40 分钟滚动 + 每周 2—3 篇真题精读' }
  ];

  // 一周排布：期末前加密到 4 个核心日（一/三/五/六），周日留缓冲用来排下周
  const WEEK_PATTERN = ['core', 'light', 'core', 'rest', 'core', 'core', 'buffer'];

  const TASK_TEMPLATES = {
    core: [
      {
        subject: 'math.gs',
        material: '李林 880 基础篇 · 一章',
        quantity: '12—15 道',
        timebox: 60,
        acceptance: '错题遮答案重做一遍，能说出错因',
        kind: 'solo'
      },
      {
        subject: 'math.gs',
        material: '20 节例题独立重做',
        quantity: '3 节',
        timebox: 50,
        acceptance: '不看答案写出完整过程',
        kind: 'solo'
      }
    ],
    light: [
      {
        subject: 'math.gs',
        material: '21—24 节看课 + 配题',
        quantity: '1 节',
        timebox: 30,
        acceptance: '能复述本节主要方法',
        kind: 'study'
      }
    ]
  };

  window.KB_SEED = { STAGES, ALWAYS_ON, WEEK_PATTERN, TASK_TEMPLATES };
})();
