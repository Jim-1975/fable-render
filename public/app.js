/* =========================================================
   概念寓言 · 前端逻辑（原生 JS，无依赖）
   页面：今天 / 往期 / 见解本 / 设置 + 阅读页
   所有后端调用都走 API.call()，换成云端还是本地后台都不用改这里
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- 常量 ---------------- */
  var LS = {
    theme: 'mo.theme',
    apiBase: 'mo.apiBase',
    apiKey: 'mo.apiKey',
    anon: 'mo.anon',
    fake: 'mo.fakeMode',
    token: 'mo.token'
  };

  var VERDICT_TEXT = {
    miss:      { badge: '…', title: '还差一点', sub: '方向暂时没对上' },
    direction: { badge: '→', title: '方向对了', sub: '还差一层' },
    hit:       { badge: '✓', title: '说到点子上了', sub: '猜中了' }
  };

  var state = {
    tab: 'today',
    story: null,
    dash: null,
    tries: 0,
    busy: false
  };
  window.__moState = state;

  /* ---------------- 小工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function paragraphs(text) {
    return String(text || '')
      .split(/\n{2,}/)
      .map(function (p) { return '<p>' + esc(p.replace(/\n/g, ' ')).trim() + '</p>'; })
      .join('');
  }
  function todayStr() {
    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
  }

  function fmtDate(s) {
    if (!s) return '';
    // 2026-12-02T20:00:00+08:00 → 12月2日
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(s);
    return (parseInt(m[2], 10)) + '月' + parseInt(m[3], 10) + '日';
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme() {
    var t = localStorage.getItem(LS.theme) || 'auto';
    document.documentElement.setAttribute('data-theme', t);
  }

  /* ---------------- 假数据（没接 API 时先看界面） ---------------- */
  var FAKE = {
    today: {
      no: 1,
      id: 'demo-1',
      date: todayStr(),
      status: 'story_sent',
      title: '借出去的那把尺',
      story:
        '镇上的米行开了三代，到了这一代，掌柜姓宋。\n\n' +
        '宋家的规矩，是量米用一把木尺——尺头上有一道细细的划痕，是老掌柜当年用刀刻的。那划痕不是刻度，是"一尺"到底算到哪儿的记号。镇上的人买米，从来不看秤，只看宋掌柜把尺往米堆里一插，划痕和米面齐了，就掏钱。\n\n' +
        '有一年，宋掌柜的侄子从外头回来，说现在都讲算账要精。他替宋家新做了十把尺，每一把都刻着整齐的刻度，还比老尺多半寸。宋掌柜用了新尺，生意果然好了——人人觉得宋家给的米实在。\n\n' +
        '又过半年，邻街的周家米行也换了尺，比宋家的还多半寸。宋掌柜咬咬牙，把尺又放长了半寸。这么你来我往，到第三年，米行的尺已经比原来长了整整两寸。\n\n' +
        '怪事是从这时候开始的：买米的人还是那么多，可宋家每年算下来，反倒不如刚换尺那年挣得多。宋掌柜夜里翻账本，翻到一半，抬头看见墙上挂着的、那把老木尺，愣了很久。\n\n' +
        '第二天早上，他把所有新尺收进柜子，只留下那把老木尺，摆回尺架上。然后他站在门口，看街上的人一个接一个地走过，谁也没停下。\n\n' +
        '他伸手去摸那道旧划痕，指尖在木头上停了很久，风从门里灌进来，吹得账本自己翻了两页。',
      myGuess: '',
      revealed: null,
      stream: []
    },
    revealed: null
  };

  FAKE.revealed = {
    judge: { concept: '古德哈特定律（Goodhart\'s Law）', related: ['棘轮效应', '指标操纵'] },
    concept: {
      name: '古德哈特定律 Goodhart\'s Law',
      definition:
        '当一个指标被拿来当作目标，它就不再是一个好指标。原本只是"顺手量一下"的东西，一旦和奖惩挂钩，人们就会围着这个数字用力，而不是围着数字背后的真实目的用力。',
      key_form: '指标一旦成为目标，就被会博弈——被衡量者会优化"被衡量的那部分"，而不是整个结果。',
      origin: {
        who: '查尔斯·古德哈特（Charles Goodhart）',
        when: '1975',
        where: '英格兰银行的论文《货币管理中的问题》',
        note: '他原本是讨论货币政策中的货币总量指标为什么不可靠，后来被推广到经济、教育、医疗与管理领域。'
      }
    },
    mapping: [
      { element: '那把老木尺上的划痕', means: '原来那个"只是顺手量一下"的指标' },
      { element: '宋家换上新尺、把尺放长', means: '为了提高数字表现而调整衡量工具' },
      { element: '周家也加长半寸', means: '指标竞赛，所有人被拖入同一场游戏' },
      { element: '尺比原来长两寸，却越挣越少', means: '指标失真后，真实目标反而被牺牲' },
      { element: '宋掌柜最后收回新尺', means: '从"量得更大"转向"重新对齐真实目的"' }
    ],
    applications: [
      { domain: '教育', point: '考试分数变成唯一目标', detail: '学校的升学率一旦被拿来考核，刷题和押题会挤占真正的学习，分数的信号功能被削弱。' },
      { domain: '管理', point: 'KPI 与考核细化到项', detail: '有些公司把客服"平均通话时长"作为指标，员工会快速挂断电话，而不是真正解决问题。' },
      { domain: '公共部门', point: '以立案数、结案率考核基层', detail: '如果只考核办案数量，就容易出现为了达标而凑数、或者不敢接难案的情况。' },
      { domain: '医疗', point: '以"手术成功率"排座次', detail: '一旦考核成功率，医生可能更不愿意接高风险病人，真正需要救治的人反而被挡在门外。' }
    ],
    boundaries:
      '它不是说"量化都没用"。当目标单一、产出可分离、又不容易造假时，量化依然有效；问题出在指标被当成了目的、并且被用来分配奖惩的时候。',
    misuse: '最常见的误解是把它当成"反对考核"的理由。其实它提醒的是：指标要成组使用，并且要和"真实目标"对得上。'
  };

  /* ---------------- 接口层 ----------------
     后端每个故事有一把"口令"(token)。从推送链接打开时，
     网址 #<口令> 里带着它，存在 localStorage 里，之后所有请求都带上。
     ------------------------------------------------- */
  var currentToken = {
    get: function () {
      var h = (location.hash || '').replace(/^#/, '');
      if (h && h !== 'story' && h.length > 8) {
        localStorage.setItem(LS.token, h);
        return h;
      }
      return localStorage.getItem(LS.token) || '';
    },
    set: function (t) {
      currentToken._t = t;
      localStorage.setItem(LS.token, t);
      try { history.replaceState(null, '', '#' + t); } catch (e) { }
    }
  };

  var API = {
    base: function () { return (localStorage.getItem(LS.apiBase) || '').replace(/\/+$/, ''); },
    key: function () { return localStorage.getItem(LS.apiKey) || ''; },
    /* Supabase 的 anon key：公开的钥匙，专门给网页用，不算秘密 */
    anon: function () { return localStorage.getItem(LS.anon) || ''; },
    /* 演示数据只在两种情况下用：手动开启，或者压根没配接口地址 */
    fake: function () { return localStorage.getItem(LS.fake) === '1' || !API.base(); },

    /*
      接口地址有两种形态：
        1) Supabase 云函数：https://xxx.supabase.co/functions/v1/mo
           所有请求都发到这一个地址，用 action 区分
        2) 本地后台：http://电脑IP:8765
           用 /api/xxx 区分
    */
    isSupabase: function () {
      return API.base().indexOf('/functions/v1/') >= 0;
    },

    call: function (action, body) {
      var base = API.base();
      if (!base) return Promise.reject(new Error('还没配置接口地址，请在「设置」里填，或打开"先看界面"'));
      var payload = Object.assign({}, body || {});
      var t = currentToken.get();
      if (t && !payload.token) payload.token = t;

      var url, finalBody;
      if (API.isSupabase()) {
        url = base;
        finalBody = Object.assign({ action: action }, payload);
        if (API.key()) finalBody.pass = API.key();
      } else {
        url = base + '/api/' + action;
        finalBody = payload;
      }

      /*
        请求头分两种：
        - Supabase 云函数：网关要求带 apikey 和 Authorization 两样，内容是项目的 anon key（公开的，可以放网页里）
        - 本地后台：只带自定义的 x-api-key 口令
      */
      var headers = { 'Content-Type': 'application/json' };
      if (API.isSupabase()) {
        var anon = API.anon();
        if (anon) {
          headers['apikey'] = anon;
          headers['Authorization'] = 'Bearer ' + anon;
        }
      } else if (API.key()) {
        headers['X-Api-Key'] = API.key();
      }

      return fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(finalBody)
      }).then(function (r) {
        return r.text().then(function (raw) {
          var data = null;
          try { data = JSON.parse(raw); } catch (e) { }
          if (!r.ok) {
            var msg = (data && data.error) ? data.error : ('接口出错 HTTP ' + r.status);
            throw new Error(msg);
          }
          if (data && data.error) throw new Error(data.error);
          return data;
        });
      });
    },

    ping: function () {
      if (!API.base()) return Promise.resolve(null);
      return API.call('ping', {});
    },

    /* 首页数据 */
    dash: function () {
      if (API.fake()) {
        return Promise.resolve({
          items: [FAKE.today],
          unread: FAKE.today.status === 'story_sent' ? 1 : 0,
          today: todayStr()
        });
      }
      return API.call('dashboard', {});
    },

    /* 故事详情（含已揭晓内容、追问记录） */
    story: function (id) {
      if (API.fake()) {
        var s = Object.assign({}, FAKE.today);
        s.revealed = FAKE.revealed;
        return Promise.resolve(s);
      }
      return API.call('story', {});
    },

    /* 交卷 */
    guess: function (id, text) {
      if (API.fake()) {
        var v = text.length > 40 ? 'hit' : 'direction';
        var comments = {
          direction: '方向有点意思——你抓到了"用尺子在量"。再想想：为什么宋家换了新尺以后，账本上的数反而越来越不好看？',
          hit: '对了。关键就在"用来衡量的东西一变，被衡量的行为也跟着变"。你能接着说清楚，为什么宋家最后要把新尺收进柜子吗？',
          miss: '再读一遍中间那几段：真正变的不是米，是那把尺。宋家一共换了几次尺？每次换完以后，街上发生了什么？'
        };
        return Promise.resolve({ verdict: v, comment: comments[v], tries: 1 });
      }
      return API.call('guess', { text: text });
    },

    /* 揭晓 */
    reveal: function (id) {
      if (API.fake()) return Promise.resolve(FAKE.revealed);
      return API.call('reveal', {});
    },

    /* 追问 */
    ask: function (id, question) {
      if (API.fake()) {
        return Promise.resolve({
          answer:
            '好问题。\n\n' +
            '1. 先说结论：这个规律最核心的一句话是——"指标一旦成了目标，就不再是好指标"。\n\n' +
            '2. 放在故事里看：宋家的老尺本来只是"顺手量一下"的工具，划痕在哪儿其实没人较真；可一旦尺子长短影响到生意账目，宋家就开始围着尺子调，而不是围着米调。\n\n' +
            '3. 现实里怎么用：当你定一个考核指标时，先问自己两个问题——被考核的人能不能很轻松地"做数字"？如果所有数字都漂亮了，真实目标会不会反而受损？\n\n' +
            '4. 怎么破：指标多设几个、互相牵制；再加一些真正难伪造的信号，比如用户复购、长期留存。'
        });
      }
      return API.call('ask', { question: question });
    }
  };

  /* ---------------- 渲染：顶栏 & 标签栏 ---------------- */
  function setTopbar(title, showBack) {
    $('#topTitle').textContent = title;
    $('#btnBack').hidden = !showBack;
    $('#btnMore').hidden = !!showBack;
  }

  function setTab(tab) {
    state.tab = tab;
    $$('.tab').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.tab === tab);
    });
  }

  function showTabbar(show) {
    $('#tabbar').style.display = show ? '' : 'none';
    if (!show) $$('.tab').forEach(function (b) { b.classList.remove('is-active'); });
  }

  function clearView() {
    var v = $('#view');
    v.innerHTML = '';
    return v;
  }

  /* ---------------- 页面：今天 ---------------- */
  function renderToday() {
    setTab('today');
    showTabbar(true);
    setTopbar('今天', false);
    var v = clearView();

    var loading = el('div', 'card glass');
    var loadText = el('p', 'muted small', '正在取今天的故事…');
    loading.appendChild(loadText);
    v.appendChild(loading);

    /* 12 秒还没回来，就提示可能连不上，别让用户一直看转圈 */
    var slowTimer = setTimeout(function () {
      loadText.textContent = '还在等…网络可能有点慢，或者后台连不上';
    }, 12000);

    API.dash().then(function (d) {
      clearTimeout(slowTimer);
      state.dash = d;
      var today = (d.items && d.items[0]) || null;
      v.innerHTML = '';

      if (!today) {
        var empty = el('div', 'card glass today-hero');
        empty.innerHTML =
          '<div class="eyebrow">今天还没有故事</div>' +
          '<h1>今天的故事还在路上</h1>' +
          '<p class="muted small">到点会自动生成。想现在就看看，"往期"里还有以前的。</p>';
        v.appendChild(empty);
        return;
      }

      var done = today.status === 'revealed';
      var guessed = today.status === 'guessed';
      var chipText = done ? '已揭晓' : guessed ? '已交卷' : '还没交卷';
      var chipCls = done || guessed ? 'chip chip-done' : 'chip';

      var hero = el('div', 'card glass today-hero');
      hero.innerHTML =
        '<div class="eyebrow">今日寓言 · 第 ' + esc(today.no) + ' 篇</div>' +
        '<h1>' + esc(today.title) + '</h1>' +
        '<div class="meta"><span>' + esc(fmtDate(today.date)) + '</span>' +
          '<span class="dot"></span><span class="' + chipCls + '"><i class="led"></i>' + chipText + '</span></div>';
      v.appendChild(hero);

      if (today.token) currentToken.set(today.token);

      var read = el('button', 'btn btn-primary');
      read.textContent = '开始读';
      read.onclick = function () { openStory(today.id); };
      v.appendChild(read);

      if (guessed && today.myGuess) {
        var c = el('div', 'card glass');
        c.innerHTML = '<p class="card-title">我上次的理解</p>' +
          '<p class="small">' + esc(today.myGuess) + '</p>';
        v.appendChild(c);
      }
    }).catch(function (err) {
      clearTimeout(slowTimer);
      v.innerHTML = '';
      var e = el('div', 'card glass');
      e.innerHTML = '<p class="card-title">连不上</p><p class="small">' + esc(err.message) +
        '</p><p class="small muted">可能是网络问题。开一下梯子，或者去「设置」检查接口地址和钥匙。</p>';
      v.appendChild(e);
    });
  }

  /* ---------------- 页面：故事 ---------------- */
  function openStory(id) {
    showTabbar(false);
    setTopbar('故事', true);
    var v = clearView();

    var loading = el('div', 'card glass');
    loading.appendChild(el('p', 'muted small', '正在打开…'));
    v.appendChild(loading);

    API.story(id).then(function (s) {
      state.story = s;
      state.tries = computeTries(s);
      v.innerHTML = '';
      renderStoryView(v, s);
      window.scrollTo({ top: 0 });
    }).catch(function (err) {
      v.innerHTML = '';
      var e = el('div', 'card glass');
      e.innerHTML = '<p class="card-title">打开失败</p><p class="small">' + esc(err.message) + '</p>';
      v.appendChild(e);
    });
  }

  function computeTries(s) {
    if (!s || !s.tries) return 0;
    return s.tries;
  }

  function renderStoryView(v, s) {
    var revealed = !!s.revealed;
    var lastVerdict = s.lastVerdict || null;

    /* 标题卡 */
    var head = el('div', 'card glass');
    head.innerHTML =
      '<div class="eyebrow">' + (s.no ? '第 ' + esc(s.no) + ' 篇' : '今日寓言') + '</div>' +
      '<h1 style="margin:10px 0 4px;font-size:26px;font-weight:680;letter-spacing:-.5px;">' + esc(s.title) + '</h1>' +
      '<div class="meta muted small">' + esc(fmtDate(s.date)) + '</div>';
    v.appendChild(head);

    /* 故事正文 */
    if (!revealed) {
      var story = el('article', 'card glass');
      var body = el('div', 'story-body');
      body.innerHTML = paragraphs(s.story);
      story.appendChild(body);
      var hints = el('div', 'story-hints');
      ['读完再想', '不用查资料', '写错了也能重来'].forEach(function (t) {
        hints.appendChild(el('span', 'hint', t));
      });
      story.appendChild(hints);
      v.appendChild(story);
    } else {
      var fold = el('details', 'card glass fold');
      fold.innerHTML = '<summary>重读故事原文</summary><div class="fold-inner story-body">' +
        paragraphs(s.story) + '</div>';
      v.appendChild(fold);
    }

    /* 交卷区（没揭晓时） */
    if (!revealed) {
      var guessCard = el('div', 'card glass');
      guessCard.innerHTML = '<p class="card-title">写下你的理解</p>';
      var field = el('div', 'field');
      var ta = el('textarea');
      ta.placeholder = '这个故事在讲什么？你觉得它背后是哪个概念？';
      ta.value = (s.myGuess || '');
      ta.maxLength = 3000;
      var count = el('span', 'count', '0 / 3000');
      function syncCount() { count.textContent = ta.value.length + ' / 3000'; }
      ta.addEventListener('input', syncCount);
      syncCount();
      field.appendChild(ta);
      field.appendChild(count);
      guessCard.appendChild(field);

      if (lastVerdict) guessCard.appendChild(renderVerdict(lastVerdict));

      var foot = el('div', 'field-foot');
      var tries = el('span', 'tries', state.tries ? '已提交 ' + state.tries + ' 次' : '还没提交过');
      var submit = el('button', 'btn btn-primary');
      submit.style.width = 'auto';
      submit.style.minWidth = '132px';
      submit.textContent = '交卷';
      submit.onclick = function () {
        var text = ta.value.trim();
        if (text.length < 2) { toast('先写两句吧'); return; }
        submit.disabled = true;
        submit.textContent = '判定中…';
        API.guess(s.id, text).then(function (res) {
          s.myGuess = text;
          s.lastVerdict = res;
          state.tries = res.tries || res.attempts || (state.tries + 1);
          tries.textContent = '已提交 ' + state.tries + ' 次';
          var old = $('.verdict', guessCard);
          if (old) old.remove();
          guessCard.insertBefore(renderVerdict(res), foot);
          submit.disabled = false;
          submit.textContent = '再交一次';
        }).catch(function (err) {
          toast(err.message || '交卷失败，稍后再试');
          submit.disabled = false;
          submit.textContent = '交卷';
        });
      };
      foot.appendChild(tries);
      foot.appendChild(submit);
      guessCard.appendChild(foot);
      v.appendChild(guessCard);

      var revealCard = el('div', 'card glass');
      revealCard.innerHTML =
        '<p class="card-title">想不出来？</p>' +
        '<p class="small muted">可以先直接揭晓原理，回头再看自己想到了哪一层。</p>';
      var revealBtn = el('button', 'btn btn-ghost', '揭晓原理');
      revealBtn.style.marginTop = '12px';
      revealBtn.onclick = function () { doReveal(s, revealBtn); };
      revealCard.appendChild(revealBtn);
      v.appendChild(revealCard);
      return;
    }

    /* 已揭晓：原理 + 对照 + 应用 + 追问 */
    v.appendChild(renderRevealBlock(s, lastVerdict));
    v.appendChild(renderMapping(s));
    v.appendChild(renderApps(s));
    v.appendChild(renderAsk(s));
  }

  function renderVerdict(res) {
    var lvl = res.verdict && VERDICT_TEXT[res.verdict] ? res.verdict : 'direction';
    var info = VERDICT_TEXT[lvl];
    var box = el('div', 'verdict');
    box.setAttribute('data-level', lvl);
    box.innerHTML =
      '<div class="verdict-head">' +
        '<div class="verdict-badge">' + info.badge + '</div>' +
        '<div><div class="verdict-title">' + esc(info.title) + '</div>' +
        '<div class="verdict-sub">' + esc(info.sub) + '</div></div>' +
      '</div>' +
      '<p>' + esc(res.comment || '') + '</p>';
    return box;
  }

  function doReveal(s, btn) {
    btn.disabled = true;
    btn.textContent = '正在整理…';
    API.reveal(s.id).then(function (r) {
      s.revealed = r;
      var v = clearView();
      window.scrollTo({ top: 0 });
      renderStoryView(v, s);
    }).catch(function (err) {
      toast(err.message || '揭晓失败，稍后再试');
      btn.disabled = false;
      btn.textContent = '揭晓原理';
    });
  }

  /* ---------- 揭晓 + 对照 + 应用 + 追问 ---------- */
  function renderRevealBlock(s, lastVerdict) {
    var r = s.revealed || {};
    var c = r.concept || {};

    /* 1. 原理本体 */
    var head = el('div', 'card glass');
    head.innerHTML = '<p class="card-title">原理揭晓</p>' +
      '<div class="reveal-name">' + esc(c.name || '') + '</div>';
    if (r.judge && r.judge.concept && (!c.name || r.judge.concept !== c.name)) {
      head.appendChild(el('div', 'reveal-en', '评审判定：' + r.judge.concept));
    }

    var kv = el('dl', 'kv');
    [['定义', c.definition], ['核心机制', c.key_form]].forEach(function (pair) {
      if (!pair[1]) return;
      kv.appendChild(el('dt', null, pair[0]));
      kv.appendChild(el('dd', null, pair[1]));
    });
    head.appendChild(kv);

    /* 提出者 */
    if (c.origin) {
      var o = c.origin;
      var ob = el('div', 'note-box');
      ob.style.marginTop = '14px';
      ob.innerHTML = '出自 <b>' + esc(o.who || '') + '</b>' +
        (o.when ? '，' + esc(o.when) : '') +
        (o.where ? '，《' + esc(o.where) + '》' : '') +
        (o.note ? '<br><span class="muted small">' + esc(o.note) + '</span>' : '');
      head.appendChild(ob);
    }

    /* 我的判定 */
    if (lastVerdict) {
      head.appendChild(el('div', 'divider'));
      head.appendChild(renderVerdict(lastVerdict));
    }
    return head;
  }

  function renderMapping(s) {
    var r = s.revealed || {};
    var wrap = el('div', 'card glass');
    wrap.innerHTML = '<p class="card-title">隐喻对照</p>';
    var list = r.mapping || [];
    if (!list.length) {
      wrap.appendChild(el('p', 'small muted', '暂无对照表'));
      return wrap;
    }
    list.forEach(function (m) {
      var row = el('div', 'map-row');
      row.innerHTML = '<div class="a">' + esc(m.element) + '</div>' +
                      '<div class="arrow">→</div>' +
                      '<div class="b">' + esc(m.means) + '</div>';
      wrap.appendChild(row);
    });
    return wrap;
  }

  function renderApps(s) {
    var r = s.revealed || {};
    var wrap = el('div', 'card glass');
    wrap.innerHTML = '<p class="card-title">现实应用</p>';
    var list = r.applications || [];
    if (!list.length) {
      wrap.appendChild(el('p', 'small muted', '暂无'));
      return wrap;
    }
    list.forEach(function (a) {
      var item = el('div', 'app-item');
      item.innerHTML = '<span class="tag">' + esc(a.domain) + '</span>' +
        '<h4>' + esc(a.point) + '</h4><p>' + esc(a.detail) + '</p>';
      wrap.appendChild(item);
    });
    if (r.boundaries) {
      var b = el('div', 'note-box');
      b.style.marginTop = '16px';
      b.innerHTML = '<b>什么时候它不适用：</b><br>' + esc(r.boundaries);
      wrap.appendChild(b);
    }
    if (r.misuse) {
      var m2 = el('div', 'note-box');
      m2.style.marginTop = '12px';
      m2.innerHTML = '<b>最常见的误解：</b><br>' + esc(r.misuse);
      wrap.appendChild(m2);
    }
    return wrap;
  }

  function renderAsk(s) {
    var wrap = el('div', 'card glass');
    wrap.innerHTML = '<p class="card-title">接着追问</p>';

    var chat = el('div', 'chat');
    chat.id = 'chatBox';
    wrap.appendChild(chat);

    var stream = s.messages || [];
    if (!stream.length) {
      chat.appendChild(el('div', 'chat-empty', '想问什么就问，比如"现实里怎么用"/"这跟 XX 是不是一回事"'));
    } else {
      stream.forEach(function (m) {
        chat.appendChild(bubble(m.role === 'user' ? 'me' : 'ai', m.text));
      });
    }

    var comp = el('div', 'composer glass');
    var ta = el('textarea');
    ta.rows = 1;
    ta.placeholder = '问点什么…';
    var send = el('button', 'send-btn');
    send.setAttribute('aria-label', '发送');
    send.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 19V6"/><path d="M6 12l6-6 6 6"/></svg>';
    send.disabled = true;

    function autoGrow() {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    }
    ta.addEventListener('input', function () {
      autoGrow();
      send.disabled = !ta.value.trim();
    });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (!send.disabled) send.onclick();
      }
    });

    send.onclick = function () {
      var q = ta.value.trim();
      if (!q) return;
      ta.value = '';
      autoGrow();
      send.disabled = true;
      if (chat.querySelector('.chat-empty')) chat.innerHTML = '';
      chat.appendChild(bubble('me', q));
      var typingBubble = bubble('ai', '');
      typingBubble.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
      chat.appendChild(typingBubble);
      typingBubble.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

      API.ask(s.id, q).then(function (res) {
        typingBubble.innerHTML = '';
        typingBubble.textContent = res.answer;
        typingBubble.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }).catch(function (err) {
        typingBubble.remove();
        toast(err.message || '追问失败，稍后再试');
      });
    };

    comp.appendChild(ta);
    comp.appendChild(send);
    wrap.appendChild(comp);
    return wrap;
  }

  function bubble(cls, text) {
    var b = el('div', 'bubble ' + cls);
    b.textContent = text;
    return b;
  }

  /* ---------------- 往期 ---------------- */
  function renderHistory() {
    setTab('history');
    showTabbar(true);
    setTopbar('往期', false);
    var v = clearView();
    v.appendChild(el('p', 'group-label', '按日期排列'));

    API.dash().then(function (d) {
      var items = (d.items || []).filter(function (x) { return true; });
      if (!items.length) {
        v.innerHTML = '';
        var e = el('div', 'empty');
        e.innerHTML = '<div class="big">◻︎</div><div>还没有故事</div>';
        v.appendChild(e);
        return;
      }
      var list = el('div', 'list');
      items.forEach(function (it) {
        var row = el('button', 'list-row glass');
        row.innerHTML =
          '<div class="no">' + esc(it.no) + '</div>' +
          '<div class="body"><div class="t">' + esc(it.title) + '</div>' +
          '<div class="s">' + esc(fmtDate(it.date)) + ' · ' +
            (it.status === 'revealed' ? '已揭晓' : it.status === 'guessed' ? '已交卷' : '未交卷') + '</div></div>' +
          '<div class="chev">›</div>';
        row.onclick = function () { openStory(it.id); };
        list.appendChild(row);
      });
      v.appendChild(list);
    }).catch(function (err) {
      v.appendChild(el('p', 'small muted', err.message));
    });
  }

  /* ---------------- 见解本 ---------------- */
  function renderNotes() {
    setTab('notes');
    showTabbar(true);
    setTopbar('见解本', false);
    var v = clearView();

    API.dash().then(function (d) {
      var mine = (d.items || []).filter(function (x) { return x.myGuess; });
      if (!mine.length) {
        var e = el('div', 'empty');
        e.innerHTML = '<div class="big">◇</div><div>这里会记下你每一次交卷</div>';
        v.appendChild(e);
        return;
      }
      var list = el('div', 'list');
      mine.forEach(function (it) {
        var row = el('button', 'list-row glass');
        row.innerHTML =
          '<div class="body" style="flex:1">' +
          '<div class="t">' + esc(it.title) + '</div>' +
          '<div class="mine">' + esc(it.myGuess) + '</div>' +
          '<div class="s">' + esc(fmtDate(it.date)) + '</div></div><div class="chev">›</div>';
        row.onclick = function () { openStory(it.id); };
        list.appendChild(row);
      });
      v.appendChild(list);
    }).catch(function (err) {
      v.appendChild(el('p', 'small muted', err.message));
    });
  }

  /* ---------------- 设置 ---------------- */
  function renderSettings() {
    setTab('settings');
    showTabbar(true);
    setTopbar('设置', false);
    var v = clearView();

    /* 外观 */
    v.appendChild(el('p', 'group-label', '外观'));
    var g1 = el('div', 'group glass');
    var themeRow = el('div', 'row');
    themeRow.innerHTML = '<div class="label">主题<small>深色 / 浅色 / 跟随系统</small></div>';
    var seg = el('div', 'seg');
    ['auto', 'light', 'dark'].forEach(function (k) {
      var b = el('button', 'seg-btn' + ((localStorage.getItem(LS.theme) || 'auto') === k ? ' on' : ''),
        k === 'auto' ? '跟随' : k === 'light' ? '浅色' : '深色');
      b.onclick = function () {
        localStorage.setItem(LS.theme, k);
        applyTheme();
        $$('.seg-btn', seg).forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      };
      seg.appendChild(b);
    });
    themeRow.appendChild(seg);
    g1.appendChild(themeRow);
    v.appendChild(g1);

    /* 接口 */
    v.appendChild(el('p', 'group-label', '接口'));
    var g2 = el('div', 'group glass');

    var fakeRow = el('div', 'row');
    fakeRow.innerHTML = '<div class="label">先看界面<small>不接接口，用演示数据，方便先试手感</small></div>';
    var sw = el('div', 'switch' + (API.fake() ? ' on' : ''));
    sw.onclick = function () {
      var on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      localStorage.setItem(LS.fake, on ? '1' : '0');
      toast(on ? '已切到演示数据' : '已切回真实接口');
    };
    fakeRow.appendChild(sw);
    g2.appendChild(fakeRow);

    var baseRow = el('div', 'row');
    baseRow.innerHTML = '<div class="label">接口地址<small>服务器网址，留空就用演示数据</small></div>';
    var baseInput = el('input');
    baseInput.type = 'text';
    baseInput.placeholder = 'https://…';
    baseInput.value = API.base();
    baseInput.onchange = function () {
      localStorage.setItem(LS.apiBase, baseInput.value.trim());
      toast('接口地址已保存');
    };
    baseRow.appendChild(baseInput);
    g2.appendChild(baseRow);

    var keyRow = el('div', 'row');
    keyRow.innerHTML = '<div class="label">访问口令<small>防别人乱刷，要和后台的 MO_PASS 一致</small></div>';
    var keyInput = el('input');
    keyInput.type = 'password';
    keyInput.placeholder = '可选';
    keyInput.value = API.key();
    keyInput.onchange = function () {
      localStorage.setItem(LS.apiKey, keyInput.value.trim());
      toast('已保存');
    };
    keyRow.appendChild(keyInput);
    g2.appendChild(keyRow);

    /* Supabase 的 anon key：只有用云函数时才需要，是公开的钥匙 */
    var anonRow = el('div', 'row');
    anonRow.innerHTML = '<div class="label">Supabase 公开钥匙<small>只用云函数时填；在后台 Settings → API 里找 anon public</small></div>';
    var anonInput = el('input');
    anonInput.type = 'password';
    anonInput.placeholder = '可选';
    anonInput.value = API.anon();
    anonInput.onchange = function () {
      localStorage.setItem(LS.anon, anonInput.value.trim());
      toast('已保存');
    };
    anonRow.appendChild(anonInput);
    g2.appendChild(anonRow);

    /* 测试连接 */
    var testRow = el('div', 'row is-btn');
    testRow.innerHTML = '<div class="label">测试连接<small>点一下，看后台通不通</small></div><div class="val">›</div>';
    testRow.onclick = function () {
      testRow.querySelector('.val').textContent = '测试中…';
      API.ping().then(function (r) {
        if (!r) {
          testRow.querySelector('.val').textContent = '没配地址';
          toast('先在上面填接口地址');
          return;
        }
        var msg = '通了';
        if (r.hasKey === false) msg = '通了，但没配 DeepSeek Key';
        if (r.hasDb === false) msg = '通了，但数据库钥匙没配';
        testRow.querySelector('.val').textContent = '✓';
        toast(msg, 3000);
      }).catch(function (err) {
        testRow.querySelector('.val').textContent = '×';
        toast('连不上：' + err.message, 4000);
      });
    };
    g2.appendChild(testRow);
    v.appendChild(g2);

    /* 关于 */
    v.appendChild(el('p', 'group-label', '关于'));
    var g3 = el('div', 'group glass');
    var about = el('div', 'row');
    about.innerHTML = '<div class="label">概念寓言<small>每天一篇寓言，故事之后再揭晓原理</small></div>';
    g3.appendChild(about);
    v.appendChild(g3);

    var info = el('p', 'small muted');
    info.style.padding = '0 6px';
    info.textContent = '说明：故事只给故事，不点题；交卷后给点评，揭晓后可以继续追问。';
    v.appendChild(info);
  }

  /* ---------------- 抽屉 ---------------- */
  function openSheet(title, html) {
    var wrap = $('#sheetWrap');
    var body = $('#sheetBody');
    body.innerHTML = '<p class="card-title">' + esc(title) + '</p>' + html;
    wrap.hidden = false;
    wrap.classList.remove('closing');
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    var wrap = $('#sheetWrap');
    wrap.classList.add('closing');
    setTimeout(function () {
      wrap.hidden = true;
      wrap.classList.remove('closing');
      document.body.style.overflow = '';
    }, 300);
  }

  /* ---------------- 路由 & 绑定 ---------------- */
  function route(tab) {
    if (tab === 'history') renderHistory();
    else if (tab === 'notes') renderNotes();
    else if (tab === 'settings') renderSettings();
    else renderToday();
  }
  window.__moOpenStory = openStory;

  function bind() {
    $$('.tab').forEach(function (b) {
      b.onclick = function () { route(b.dataset.tab); };
    });
    $('#btnBack').onclick = function () {
      setTab('today');
      renderToday();
    };
    $('#btnMore').onclick = function () {
      openSheet('关于这个 App', '<p class="small muted">点「设置」可以改主题、填接口地址。</p>');
    };
    $('#sheetScrim').onclick = closeSheet;
  }

  /* ---------------- 启动 ---------------- */
  /* 如果页面本身就是后台服务发出来的（http://），就自动把接口地址指向它自己 */
  (function autoBind() {
    if (location.protocol.indexOf('http') === 0 && !localStorage.getItem(LS.apiBase)) {
      localStorage.setItem(LS.apiBase, location.origin);
    }
  })();

  applyTheme();
  bind();
  renderToday();
})();
