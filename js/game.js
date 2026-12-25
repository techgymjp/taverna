/*
 * 食べるな危険 ゲーム本体
 * 仲間のハンターのために、野山に次々と生えてくる植物・きのこから
 * 食べられるものだけを収穫する。雑草や毒を採るとライフが減り、ハンターが怒る。
 */
(() => {
  const TIME = 60000; // 1回の制限時間（ミリ秒）
  const LIVES = 3;
  const CELLS = 12; // 畑のマス（4 × 3）
  const STAGE_KEY = 'taberuna.stage';
  const CLEAR_KEY = 'taberuna.cleared';

  const $ = (id) => document.getElementById(id);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
  const fill = (tpl, vars) => tpl.replace(/\{(\w)\}/g, (_, k) => vars[k]);

  const state = {
    stage: loadStage(), running: false, paused: false,
    elapsed: 0, last: 0, nextSpawn: 0, nextOrder: 0,
    score: 0, lives: LIVES, combo: 0, maxCombo: 0, harvested: 0,
    cells: [], order: null, basket: {}, mistakes: [], marks: [],
    screen: 'title', halt: false, continues: 0,
    rankingStage: 'herb', zukanStage: 'herb', zukanKind: 'all', lastRecord: null, raf: 0,
  };

  // ---------- ハンターのセリフ（{n} に名前が入る。文言は js/i18n.js） ----------
  const T = I18N.t;
  const ORDERS = T('orders');
  const PRAISES = T('praises');
  const ORDER_DONE = T('orderDone');
  // 間違えたときは、かならず「こら、それは○○だ！」と名前を言う
  const ANGRY_WEED = T('angryWeed');
  const ANGRY_POISON = T('angryPoison');
  const LEVEL_UP = T('levelUp');

  // ---------- ハンターのイラスト ----------
  function hunterSvg(mood = 'normal') {
    const angry = mood === 'angry';
    const face = angry ? '#ff9c84' : '#f6c79a';
    const mouth = {
      normal: '<path d="M 52 82 Q 60 87 68 82" fill="none" stroke="#233050" stroke-width="3" stroke-linecap="round"/>',
      happy: '<path d="M 48 79 Q 60 96 72 79 Z" fill="#c4473a" stroke="#233050" stroke-width="2.5" stroke-linejoin="round"/>',
      angry: '<path d="M 47 86 Q 60 74 73 86 Z" fill="#7a1f1f" stroke="#233050" stroke-width="2.5" stroke-linejoin="round"/><path d="M 51 84 L 69 84" stroke="#fff" stroke-width="2.5"/>',
    }[mood];
    const eyes = mood === 'happy'
      ? '<path d="M 42 62 Q 47 56 52 62 M 68 62 Q 73 56 78 62" fill="none" stroke="#233050" stroke-width="3.5" stroke-linecap="round"/>'
      : `<circle cx="47" cy="62" r="${angry ? 3.4 : 4}" fill="#233050"/><circle cx="73" cy="62" r="${angry ? 3.4 : 4}" fill="#233050"/>`;
    const brows = angry
      ? '<path d="M 38 50 L 54 57 M 82 50 L 66 57" stroke="#233050" stroke-width="5" stroke-linecap="round"/>'
      : '<path d="M 39 54 L 53 51 M 81 54 L 67 51" stroke="#233050" stroke-width="5" stroke-linecap="round"/>';
    const vein = angry ? '<path d="M 86 30 l 6 6 m 0 -6 l -6 6 M 96 22 l 6 6 m 0 -6 l -6 6" stroke="#e8202a" stroke-width="3.5" stroke-linecap="round"/><path d="M 14 44 q -6 -8 0 -14 M 106 44 q 6 -8 0 -14" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>' : '';
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${T('hunter')}">
      <path d="M 10 124 Q 14 96 60 94 Q 106 96 110 124 Z" fill="#5b7a3a" stroke="#233050" stroke-width="3"/>
      <path d="M 34 100 L 34 124 M 86 100 L 86 124" stroke="#f08a1e" stroke-width="8"/>
      <path d="M 50 95 L 60 108 L 70 95" fill="#c8402a" stroke="#233050" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="28" cy="66" r="7" fill="${face}" stroke="#233050" stroke-width="2.5"/>
      <circle cx="92" cy="66" r="7" fill="${face}" stroke="#233050" stroke-width="2.5"/>
      <ellipse cx="60" cy="66" rx="32" ry="30" fill="${face}" stroke="#233050" stroke-width="3"/>
      <path d="M 30 72 Q 32 100 60 101 Q 88 100 90 72 Q 82 84 72 80 Q 60 90 48 80 Q 38 84 30 72 Z" fill="#6a4630" stroke="#233050" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M 44 76 Q 52 71 60 75 Q 68 71 76 76" fill="none" stroke="#6a4630" stroke-width="6" stroke-linecap="round"/>
      ${mouth}
      <path d="M 26 46 Q 26 14 60 14 Q 94 14 94 46 Z" fill="#f08a1e" stroke="#233050" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 20 46 Q 60 38 104 48 Q 102 54 92 52 Q 60 46 26 52 Z" fill="#e0701a" stroke="#233050" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 40 24 Q 60 20 80 24" fill="none" stroke="#ffd09a" stroke-width="3" stroke-linecap="round"/>
      ${brows}${eyes}
      <circle cx="40" cy="74" r="4.5" fill="#ff8a7a" opacity=".6"/><circle cx="80" cy="74" r="4.5" fill="#ff8a7a" opacity=".6"/>
      ${vein}
    </svg>`;
  }

  function setHunter(id, mood) {
    const el = $(id);
    el.innerHTML = hunterSvg(mood);
    el.classList.toggle('angry', mood === 'angry');
    el.classList.remove('talk');
    void el.offsetWidth; // アニメーションをやり直す
    el.classList.add('talk');
  }

  // ---------- Android アプリ（Capacitor）----------
  // Web 版では Capacitor がないので、アプリ用の処理は何もしない
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const plugin = (name) => (NATIVE && window.Capacitor.Plugins ? window.Capacitor.Plugins[name] : null);

  // ---------- 画面切り替え ----------
  function show(name) {
    state.screen = name;
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
    window.scrollTo(0, 0);
    updateBanner();
  }

  // バナー広告：タイトル画面・ポーズ画面・結果画面だけ（プレイ中は畑と重なるので出さない）
  function updateBanner() {
    Ads.setBanner(state.screen === 'title' || state.screen === 'result' || (state.screen === 'play' && !$('pause').hidden));
  }

  // ---------- 保存 ----------
  function loadStage() {
    try {
      const s = localStorage.getItem(STAGE_KEY);
      return STAGES.some((x) => x.id === s) && isUnlocked(s) ? s : 'herb';
    } catch { return 'herb'; }
  }
  function cleared() {
    try { return JSON.parse(localStorage.getItem(CLEAR_KEY)) || {}; } catch { return {}; }
  }
  function markCleared(stage) {
    const c = cleared();
    c[stage] = true;
    try { localStorage.setItem(CLEAR_KEY, JSON.stringify(c)); } catch { /* 保存できなくても遊べる */ }
  }
  function isUnlocked(stageId) {
    const st = STAGES.find((s) => s.id === stageId);
    return !st.unlock || !!cleared()[st.unlock];
  }

  const stageOf = (id) => STAGES.find((s) => s.id === id);
  const poolOf = (stage) => SPECIES.filter((s) => s.stage === stage);

  // ---------- 紙吹雪 ----------
  const COLORS = ['#ff5c8a', '#ffd23f', '#3ec6e0', '#3ddc84', '#ff9f43', '#9b6dff'];
  function confetti(target, count = 24) {
    const rect = target ? target.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 3, width: 0, height: 0 };
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const box = $('confetti');
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 160;
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.background = pick(COLORS);
      p.style.setProperty('--dx', `${Math.cos(a) * d}px`);
      p.style.setProperty('--dy', `${Math.sin(a) * d + 120}px`);
      p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
      box.appendChild(p);
      setTimeout(() => p.remove(), 1100);
    }
  }

  // ---------- イラストを枠いっぱいに ----------
  // 絵の余白を切り詰めて、枠いっぱいに大きく見せる（根元・地面は下にそろえる）
  function fitArt(root) {
    requestAnimationFrame(() => {
      root.querySelectorAll('svg').forEach((svg) => {
        if (svg.dataset.fit) return;
        // 背景（丸太・幹）はいったん隠して、本体だけの大きさをはかる
        const subs = svg.querySelectorAll('.sub');
        subs.forEach((g) => { g.style.display = 'none'; });
        let bb;
        try { bb = svg.getBBox(); } catch { bb = null; }
        subs.forEach((g) => { g.style.display = ''; });
        if (!bb || !bb.width || !bb.height) return;
        const pad = 3;
        const size = Math.max(bb.width, bb.height, 30) + pad * 2;
        const x = bb.x + bb.width / 2 - size / 2;
        const y = Math.min(bb.y - pad, bb.y + bb.height + pad - size);
        svg.setAttribute('viewBox', `${x.toFixed(1)} ${y.toFixed(1)} ${size.toFixed(1)} ${size.toFixed(1)}`);
        svg.dataset.fit = '1';
      });
    });
  }

  // ---------- タイトル ----------
  function renderTitle() {
    // 食べられるものと、そっくりな毒のペアを並べて見せる
    const pairs = SPECIES.filter((s) => s.kind === 'poison' && Array.isArray(s.like));
    const bad = pick(pairs);
    const good = SPECIES_BY_ID[pick(bad.like)];
    $('title-vs').innerHTML = `<figure class="ok">${Art.render(good)}<figcaption>${good.name}<small>${T('edible')}</small></figcaption></figure><span class="vs">VS</span><figure class="ng">${Art.render(bad)}<figcaption>${bad.name}<small>${T('poisonous')}</small></figcaption></figure>`;
    $('title-hunter').innerHTML = hunterSvg('happy');
    renderStages();
    show('title');
    fitArt($('title-vs'));
    Sound.startBgm('title');
  }

  function renderStages() {
    const box = $('stages');
    box.innerHTML = '';
    STAGES.forEach((st) => {
      const open = isUnlocked(st.id);
      const pool = poolOf(st.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stage stage-${st.id}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(st.id === state.stage));
      btn.disabled = !open;
      btn.innerHTML = `<span class="icon">${open ? st.icon : '🔒'}</span><b>${st.label}</b>`
        + `<small>${open ? T('stageInfo', { n: pool.length, q: st.quota }) : T('unlockHint', { s: stageOf(st.unlock).label })}</small>`
        + (cleared()[st.id] ? '<em class="cleared">CLEAR</em>' : '');
      btn.addEventListener('click', () => {
        state.stage = st.id;
        try { localStorage.setItem(STAGE_KEY, st.id); } catch { /* 保存できなくても遊べる */ }
        Sound.play('tap');
        renderStages();
      });
      box.appendChild(btn);
    });
    const top = Ranking.list(state.stage)[0];
    $('best-score').textContent = top ? T('bestLine', { s: stageOf(state.stage).label, score: top.score, name: top.name }) : '';
  }

  // ---------- 畑 ----------
  function buildField() {
    const field = $('field');
    field.innerHTML = '';
    field.dataset.stage = state.stage;
    state.cells = [];
    for (let i = 0; i < CELLS; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plot';
      btn.setAttribute('aria-label', T('plotEmpty'));
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(i); });
      btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(i); } });
      field.appendChild(btn);
      state.cells.push({ el: btn, item: null });
    }
  }

  // 経過時間から、出てくる種のむずかしさの上限を決める
  const maxLevel = () => (state.elapsed < 15000 ? 1 : state.elapsed < 35000 ? 2 : 3);

  function available(kindFilter) {
    const lv = maxLevel();
    return poolOf(state.stage).filter((s) => kindFilter(s.kind) && s.level <= lv);
  }

  // 次に生える種を決める（注文の品や、そっくりな毒が混ざりやすい）
  function chooseSpecies() {
    const goods = available((k) => k === 'good');
    const bads = available((k) => k !== 'good');
    if (Math.random() < 0.52) {
      if (state.order && Math.random() < 0.25) return state.order;
      return pick(goods);
    }
    if (Math.random() < 0.4) {
      const target = state.order && Math.random() < 0.6 ? state.order : pick(goods);
      const looks = bads.filter((b) => Array.isArray(b.like) && b.like.includes(target.id));
      if (looks.length) return pick(looks);
    }
    return pick(bads);
  }

  function spawn() {
    const empty = state.cells.filter((c) => !c.item);
    if (!empty.length) return;
    const cell = pick(empty);
    const sp = chooseSpecies();
    const t = state.elapsed / TIME;
    const life = lerp(3600, 2200, t) * (0.85 + Math.random() * 0.3);
    cell.item = { sp, born: state.elapsed, life };
    // 丸太・木の幹に生えるきのこは、幹が畑の外へ飛び出さないよう控えめに拡大する
    const onWood = sp.stage === 'kinoko' && (sp.look.on || ['shelf', 'bracket'].includes(sp.look.form));
    cell.el.innerHTML = `<span class="sprout"${onWood ? ' data-wood' : ''}>${Art.render(sp)}</span>`;
    cell.el.className = 'plot grow';
    cell.el.setAttribute('aria-label', T('plotGrowing'));
  }

  function clearCell(cell, cls, delay = 450) {
    cell.item = null;
    cell.el.className = `plot ${cls}`;
    cell.el.setAttribute('aria-label', T('plotEmpty'));
    const el = cell.el;
    setTimeout(() => {
      if (!state.cells.some((c) => c.el === el && c.item)) {
        el.className = 'plot';
        el.innerHTML = '';
      }
    }, delay);
  }

  // 引き抜いたときに根元から舞い上がる土ぼこり
  function dust(cell) {
    const box = document.createElement('span');
    box.className = 'dust';
    for (let i = 0; i < 14; i++) {
      const p = document.createElement('i');
      const a = (-160 + Math.random() * 140) * Math.PI / 180; // 上向きに広がる
      const d = 26 + Math.random() * 44;
      const size = 14 + Math.random() * 16;
      p.style.width = p.style.height = `${size}px`;
      p.style.setProperty('--dx', `${Math.cos(a) * d}px`);
      p.style.setProperty('--dy', `${Math.sin(a) * d}px`);
      p.style.animationDelay = `${Math.random() * 60}ms`;
      box.appendChild(p);
    }
    cell.el.appendChild(box);
    setTimeout(() => box.remove(), 800);
  }

  // 浮かび上がる文字（+10 など）
  function floatText(cell, text, cls) {
    const s = document.createElement('span');
    s.className = `float ${cls}`;
    s.textContent = text;
    cell.el.appendChild(s);
  }

  // ---------- 注文 ----------
  function newOrder() {
    const goods = available((k) => k === 'good');
    // そっくりな毒がある品を優先して注文する
    const tricky = goods.filter((g) => SPECIES.some((b) => b.kind !== 'good' && Array.isArray(b.like) && b.like.includes(g.id)));
    let next = pick(Math.random() < 0.6 && tricky.length ? tricky : goods);
    if (state.order && next.id === state.order.id) next = pick(goods);
    state.order = next;
    state.nextOrder = state.elapsed + 10000;
    const lv = maxLevel();
    const intro = lv > state.shownLevel ? LEVEL_UP[lv] || '' : '';
    state.shownLevel = lv;
    const line = intro + pick(ORDERS);
    $('order').innerHTML = fill(line, { n: `<span class="target">${next.name}</span>` }) + `<small>${T('orderNote')}</small>`;
    setHunter('play-hunter', 'normal');
    Sound.play('order');
    Sound.say(fill(line, { n: next.name }));
  }

  // ---------- タップ ----------
  function tap(i) {
    if (!state.running || state.paused || state.halt) return;
    const cell = state.cells[i];
    const item = cell.item;
    if (!item) return;
    const sp = item.sp;
    if (sp.kind === 'good') {
      const isOrder = state.order && sp.id === state.order.id;
      state.combo++;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.harvested++;
      const pts = (isOrder ? 30 : 10) + Math.min(state.combo - 1, 10) * 2;
      state.score += pts;
      state.basket[sp.id] = (state.basket[sp.id] || 0) + 1;
      state.marks.push(isOrder ? '⭐' : '🌿');
      floatText(cell, `+${pts}`, isOrder ? 'order' : 'ok');
      dust(cell);
      clearCell(cell, 'picked');
      Sound.play('harvest', state.combo, isOrder);
      if (isOrder) {
        confetti(cell.el, 30);
        const line = fill(pick(ORDER_DONE), { n: sp.name });
        $('order').textContent = line;
        setHunter('play-hunter', 'happy');
        Sound.say(line);
        state.order = null;
        state.nextOrder = state.elapsed + 1400;
      } else if (state.combo % 5 === 0) {
        $('order').textContent = T('comboLine', { c: state.combo, p: pick(PRAISES) });
        setHunter('play-hunter', 'happy');
        state.nextOrder = Math.max(state.nextOrder, state.elapsed + 1400);
        state.order = null;
      }
    } else {
      mistake(cell, sp);
    }
    updateHud();
  }

  function mistake(cell, sp) {
    state.combo = 0;
    state.lives--;
    state.marks.push(sp.kind === 'poison' ? '☠️' : '🌾');
    if (!state.mistakes.includes(sp)) state.mistakes.push(sp);
    const poison = sp.kind === 'poison';
    floatText(cell, T(poison ? 'floatPoison' : 'floatWeed', { w: sp.name }), 'ng');
    clearCell(cell, 'bad', 700);
    const line = `${T('angry', { w: sp.name })} ${pick(poison ? ANGRY_POISON : ANGRY_WEED)}`;
    $('order').textContent = line;
    setHunter('play-hunter', 'angry');
    Sound.play(poison ? 'poison' : 'miss');
    Sound.say(line);
    const stamp = $('stamp');
    stamp.textContent = T(poison ? 'stampPoison' : 'stampWeed');
    stamp.className = `stamp ${poison ? 'poison' : 'weed'}`;
    stamp.hidden = false;
    clearTimeout(mistake.timer);
    mistake.timer = setTimeout(() => { stamp.hidden = true; }, 1000);
    $('field').classList.remove('shake');
    void $('field').offsetWidth;
    $('field').classList.add('shake');
    // 怒ったあと、少しして次の注文へ
    state.order = null;
    state.nextOrder = state.elapsed + 1800;
    if (state.lives <= 0) outOfLives();
  }

  // ---------- コンティニュー（アプリのみ：リワード広告を最後まで見るとライフ+1。1ゲーム1回） ----------
  // 怒られるところを見届けられるよう少し待ってから出し、数秒で自動的にゲームオーバーへ進める
  const CONTINUE_DELAY = 2500;
  const CONTINUE_WAIT = 8;
  const cont = { timer: 0, tick: 0, left: 0, busy: false };

  function outOfLives() {
    if (Ads.canReward && !state.continues) {
      state.halt = true; // 時間を止めて待つ
      cont.timer = setTimeout(showContinue, CONTINUE_DELAY);
    } else {
      state.running = false;
      setTimeout(finish, 900);
    }
  }
  function showContinue() {
    if (!state.halt || state.screen !== 'play') return;
    Object.assign(cont, { left: CONTINUE_WAIT, busy: false });
    $('continue-note').innerHTML = T('continueNote');
    $('btn-continue-watch').disabled = false;
    $('btn-continue-watch').textContent = T('continueWatch');
    $('btn-continue-skip').textContent = T('continueSkip', { s: cont.left });
    $('continue').hidden = false;
    clearInterval(cont.tick);
    cont.tick = setInterval(() => {
      if (cont.busy) return;
      cont.left--;
      $('btn-continue-skip').textContent = T('continueSkip', { s: Math.max(0, cont.left) });
      if (cont.left <= 0) giveUp();
    }, 1000);
  }
  function closeContinue() {
    clearTimeout(cont.timer);
    clearInterval(cont.tick);
    $('continue').hidden = true;
  }
  function giveUp() {
    if ($('continue').hidden && !state.halt) return;
    closeContinue();
    state.halt = false;
    state.running = false;
    finish();
  }
  $('btn-continue-skip').addEventListener('click', () => { Sound.play('tap'); giveUp(); });
  $('btn-continue-watch').addEventListener('click', async () => {
    if (cont.busy) return;
    cont.busy = true;
    $('btn-continue-watch').disabled = true;
    $('btn-continue-watch').textContent = T('continueLoading');
    const result = await Ads.showRewarded();
    if (result === 'unavailable') {
      $('continue-note').textContent = T('continueFail');
      setTimeout(giveUp, 1500);
      return;
    }
    if (result !== 'rewarded') { giveUp(); return; }
    // 最後まで見たら、ライフ1つで続きから
    closeContinue();
    state.continues++;
    state.lives = 1;
    state.halt = false;
    state.last = performance.now();
    updateHud();
    const line = T('continueGo');
    $('order').textContent = line;
    setHunter('play-hunter', 'happy');
    Sound.say(line);
    Sound.startBgm('play');
  });

  // ---------- HUD ----------
  function updateHud() {
    const st = stageOf(state.stage);
    $('hud-lives').innerHTML = [...Array(LIVES)].map((_, i) => `<span class="${i < state.lives ? 'on' : 'off'}">❤</span>`).join('');
    $('hud-score').textContent = T('points', { n: state.score });
    const h = $('hud-harvest');
    h.textContent = T('harvestChip', { n: state.harvested, q: st.quota });
    h.classList.toggle('done', state.harvested >= st.quota);
    const combo = $('hud-combo');
    combo.hidden = state.combo < 2;
    combo.textContent = T('combo', { n: state.combo });
  }

  function updateTimer() {
    const left = Math.max(0, TIME - state.elapsed);
    $('hud-time').style.width = `${(left / TIME) * 100}%`;
    const sec = Math.ceil(left / 1000);
    const el = $('hud-sec');
    if (el.textContent !== String(sec)) {
      el.textContent = sec;
      if (sec <= 5 && sec > 0 && state.running) Sound.play('tick');
    }
    $('hud-time').parentElement.classList.toggle('hurry', sec <= 10);
  }

  // ---------- ゲームの進行 ----------
  function loop(now) {
    if (!state.running) return;
    const dt = Math.min(100, now - state.last);
    state.last = now;
    if (!state.paused && !state.halt) {
      state.elapsed += dt;
      const t = state.elapsed / TIME;
      if (state.elapsed >= state.nextSpawn) {
        spawn();
        // 時間がたつほど早く生える
        state.nextSpawn = state.elapsed + lerp(900, 420, t) * (0.8 + Math.random() * 0.4);
        if (Math.random() < lerp(0.1, 0.35, t)) spawn();
      }
      if (state.elapsed >= state.nextOrder) newOrder();
      // 時間切れの植物はしおれて消える
      state.cells.forEach((c) => {
        if (!c.item) return;
        const age = state.elapsed - c.item.born;
        if (age > c.item.life) clearCell(c, 'gone', 400);
        else if (age > c.item.life - 700) c.el.classList.add('wilt');
      });
      updateTimer();
      if (state.elapsed >= TIME) {
        state.running = false;
        finish();
        return;
      }
    }
    state.raf = requestAnimationFrame(loop);
  }

  function start() {
    if (!isUnlocked(state.stage)) state.stage = 'herb';
    Sound.stopBgm();
    Sound.play('depart');
    closeContinue();
    $('pause').hidden = true;
    Object.assign(state, {
      running: false, paused: false, halt: false, continues: 0, elapsed: 0, nextSpawn: 0, nextOrder: 0, shownLevel: 1,
      score: 0, lives: LIVES, combo: 0, maxCombo: 0, harvested: 0, order: null, basket: {}, mistakes: [], marks: [],
    });
    cancelAnimationFrame(state.raf);
    buildField();
    updateHud();
    updateTimer();
    show('play');
    document.querySelector('.field-wrap').dataset.stage = state.stage;
    const st = stageOf(state.stage);
    const intro = T('arrive', { place: st.place, desc: st.desc });
    $('order').textContent = intro;
    setHunter('play-hunter', 'normal');
    // 出発のファンファーレを聞かせてから、ハンターのひとことと3・2・1
    clearTimeout(start.timer);
    start.timer = setTimeout(() => {
      Sound.say(intro);
      countdown(3);
    }, 1100);
  }

  function countdown(n) {
    // カウントダウン中に小屋へ戻ったら止める
    if (!$('screen-play').classList.contains('active')) return;
    const el = $('countdown');
    el.hidden = false;
    el.textContent = n || T('go');
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    if (n) Sound.play('count', n);
    else Sound.play('go');
    if (n) {
      setTimeout(() => countdown(n - 1), 750);
    } else {
      setTimeout(() => { el.hidden = true; }, 500);
      Sound.startBgm('play');
      state.running = true;
      state.last = performance.now();
      state.nextOrder = 600;
      state.raf = requestAnimationFrame(loop);
    }
  }

  // ---------- 一時停止 ----------
  function openPause() {
    if (!state.running || state.halt || !$('pause').hidden) return;
    state.paused = true;
    $('pause').hidden = false;
    Sound.stopBgm();
    updateBanner();
  }
  function closePause() {
    $('pause').hidden = true;
    state.paused = false;
    state.last = performance.now();
    if (state.running) Sound.startBgm('play');
    updateBanner();
  }
  $('btn-pause').addEventListener('click', () => { Sound.play('tap'); openPause(); });

  // 別のアプリやタブに切り替えたら一時停止して音を止める（広告の表示中は広告側が音を止めている）
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (!Ads.showing) openPause();
      Sound.suspend();
    } else {
      state.last = performance.now();
      if (!Ads.showing) Sound.resume();
    }
  });

  // ---------- 結果 ----------
  function rankOf(win, harvested, quota) {
    const rank = (key, mood) => {
      const [title, msg] = T(key);
      return { title, msg: msg.replace('{q}', quota), mood };
    };
    if (!win) return state.lives <= 0 ? rank('rankSick', 'angry') : rank('rankApprentice', 'normal');
    if (harvested >= quota * 1.6) return rank('rankLegend', 'happy');
    if (harvested >= quota * 1.3) return rank('rankPro', 'happy');
    return rank('rankFull', 'happy');
  }

  function finish() {
    state.running = false;
    state.halt = false;
    closeContinue();
    $('pause').hidden = true;
    cancelAnimationFrame(state.raf);
    const st = stageOf(state.stage);
    const win = state.lives > 0 && state.harvested >= st.quota;
    const rank = rankOf(win, state.harvested, st.quota);
    const firstClear = win && !cleared()[st.id];
    if (win) markCleared(st.id);

    $('r-title').textContent = T(win ? 'resultWin' : state.lives <= 0 ? 'resultDead' : 'resultShort');
    $('r-title').className = `result-title ${win ? 'win' : 'lose'}`;
    $('r-stage').textContent = `${st.icon} ${st.label}`;
    $('r-score').textContent = state.score;
    $('r-detail').textContent = T('detail', { n: state.harvested, q: st.quota, c: state.maxCombo, m: LIVES - state.lives + state.continues })
      + (state.continues ? T('continuedDetail', { n: state.continues }) : '');
    $('r-rank').textContent = rank.title;
    $('r-msg').textContent = rank.msg;

    const next = STAGES.find((s) => s.unlock === st.id);
    $('r-unlock').hidden = !(firstClear && next);
    if (next) $('r-unlock').textContent = T('unlocked', { icon: next.icon, s: next.label });
    $('btn-next-stage').hidden = !(win && next);
    if (next) $('btn-next-stage').textContent = T('nextStage', { s: next.label });

    const name = Ranking.getName() || T('defaultName');
    const rec = Ranking.add(st.id, { name, score: state.score, harvest: state.harvested, win, title: rank.title });
    state.lastRecord = rec.id;
    $('r-rankin').hidden = !rec.rank;
    $('r-rankin').textContent = rec.rank === 1 ? T('rankFirst') : T('rankIn', { n: rec.rank });

    // 収穫したもの
    const got = Object.entries(state.basket).sort((a, b) => b[1] - a[1]);
    $('r-basket').innerHTML = got.length
      ? `<h3>${T('basketTitle')}</h3><div class="basket-items">${got.map(([id, n]) => `<figure>${Art.render(SPECIES_BY_ID[id])}<figcaption>${SPECIES_BY_ID[id].name}<b>×${n}</b></figcaption></figure>`).join('')}</div>`
      : '';
    $('review').innerHTML = state.mistakes.length
      ? `<h3>${T('reviewTitle')}</h3>${state.mistakes.map(speciesCard).join('')}`
      : '';
    setupShare(rank, win);
    show('result');
    fitArt($('r-basket'));
    fitArt($('review'));
    setHunter('result-hunter', rank.mood);

    Sound.stopBgm();
    Sound.play('fanfare', win);
    // ファンファーレのあとは、タイトルの曲に戻す
    clearTimeout(finish.bgm);
    finish.bgm = setTimeout(() => {
      if ($('screen-result').classList.contains('active')) Sound.startBgm('title');
    }, 2800);
    setTimeout(() => Sound.say(rank.msg), 1500);
    if (win) {
      confetti(null, 60);
      setTimeout(() => confetti(null, 60), 500);
    }
  }

  // ---------- SNS シェア ----------
  // シェアするリンク先（Web 版のゲーム：GitHub Pages）
  const SHARE_URL = 'https://techgymjp.github.io/taverna/';
  // ハッシュタグ：ゲーム名（言語ごと）と #techgym。同じものは二重に付けない
  const HASHTAGS = [...new Set([T('hashtag'), 'techgym'])];
  const TAGS = HASHTAGS.map((h) => `#${h}`).join(' ');
  let shareText = '';

  function setupShare(rank, win) {
    const st = stageOf(state.stage);
    const marks = state.marks.slice(0, 40).join('');
    $('share-marks').textContent = marks;
    const extra = (win ? T('shareWin') : '') + (state.continues ? T('shareContinued', { n: state.continues }) : '');
    shareText = T('shareText', { s: st.label, score: state.score, n: state.harvested, win: extra, t: rank.title });
    const enc = encodeURIComponent;
    $('share-x').href = `https://twitter.com/intent/tweet?text=${enc(shareText)}&url=${enc(SHARE_URL)}&hashtags=${enc(HASHTAGS.join(','))}`;
    $('share-line').href = `https://line.me/R/msg/text/?${enc(`${shareText}\n${TAGS}\n${SHARE_URL}`)}`;
    $('share-fb').href = `https://www.facebook.com/sharer/sharer.php?u=${enc(SHARE_URL)}`;
    $('share-native').hidden = !(navigator.share || plugin('Share'));
    $('share-toast').textContent = '';
  }

  function toast(msg) {
    const el = $('share-toast');
    el.textContent = msg;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.textContent = ''; }, 2500);
  }

  async function copyShare() {
    const text = `${shareText}\n${TAGS}\n${SHARE_URL}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // クリップボード API が使えない環境向け
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast(T('copied'));
  }

  async function nativeShare() {
    // アプリでは Android の共有メニューを出す
    const share = plugin('Share');
    if (share) {
      try { await share.share({ title: T('pageTitle'), text: `${shareText}\n${TAGS}`, url: SHARE_URL, dialogTitle: T('shareDialog') }); } catch { /* キャンセル */ }
      return;
    }
    try {
      await navigator.share({ title: T('pageTitle'), text: `${shareText}\n${TAGS}`, url: SHARE_URL });
    } catch { /* キャンセルされたときは何もしない */ }
  }

  ['share-x', 'share-line', 'share-fb'].forEach((id) => $(id).addEventListener('click', () => Sound.play('tap')));
  $('share-copy').addEventListener('click', () => { Sound.play('tap'); copyShare(); });
  $('share-native').addEventListener('click', () => { Sound.play('tap'); nativeShare(); });

  // ---------- ランキング ----------
  const MEDALS = ['🥇', '🥈', '🥉'];
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function tabs(boxId, items, current, onPick) {
    const box = $(boxId);
    box.innerHTML = '';
    items.forEach((it) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'genre';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-checked', String(it.id === current));
      btn.setAttribute('aria-selected', String(it.id === current));
      btn.innerHTML = `<span class="icon">${it.icon}</span>${it.label}${it.count != null ? `<small>${it.count}</small>` : ''}`;
      btn.addEventListener('click', () => { Sound.play('tap'); onPick(it.id); });
      box.appendChild(btn);
    });
  }

  function renderRanking(stage = state.rankingStage) {
    state.rankingStage = stage;
    tabs('ranking-tabs', STAGES, stage, renderRanking);
    const rows = Ranking.list(stage);
    $('ranking-list').innerHTML = rows.length
      ? `<ol>${rows.map((r, i) => `
          <li class="${r.id === state.lastRecord ? 'latest' : ''}">
            <span class="pos">${MEDALS[i] || `${i + 1}`}</span>
            <span class="who">${escapeHtml(r.name)}<small>${escapeHtml(r.title)}</small></span>
            <span class="pts">${r.score}<small>${T('pointsUnit')}</small></span>
            <span class="time">${T('harvestShort', { n: r.harvest })}${r.win ? ' ✅' : ''}<small>${Ranking.formatDate(r.date)}</small></span>
          </li>`).join('')}</ol>`
      : `<p class="empty">${T('emptyRanking')}</p>`;
    $('btn-ranking-clear').hidden = !rows.length;
  }

  function showRanking(stage) {
    Sound.play('tap');
    renderRanking(stage);
    show('ranking');
  }

  // ---------- 図鑑 ----------
  function speciesCard(s) {
    const k = KINDS[s.kind];
    const like = likeNames(s);
    return `<article class="pair sp kind-${s.kind}">
      <figure class="sp-art">${Art.render(s)}</figure>
      <div class="sp-body">
        <p class="sp-name"><span class="kind">${k.badge} ${k.label}</span><b>${s.name}</b><span class="lv" data-level="${s.level}">${LEVELS[s.level].stars}</span></p>
        <p class="point">${s.point}</p>
        ${like ? `<p class="like">${T(s.kind === 'good' ? 'likeGood' : 'likeBad')}${T('colon')}<b>${escapeHtml(like)}</b></p>` : ''}
      </div>
    </article>`;
  }

  const KIND_TABS = [
    { id: 'all', icon: '🗂️', label: T('kindAll') },
    { id: 'good', icon: '🍽️', label: KINDS.good.label },
    { id: 'weed', icon: '🌾', label: KINDS.weed.label },
    { id: 'poison', icon: '☠️', label: KINDS.poison.label },
  ];

  function renderZukan() {
    const stage = state.zukanStage, kind = state.zukanKind;
    tabs('zukan-tabs', STAGES.map((s) => ({ ...s, count: T('speciesCount', { n: poolOf(s.id).length }) })), stage, (id) => { state.zukanStage = id; state.zukanKind = 'all'; renderZukan(); });
    const pool = poolOf(stage);
    const kinds = KIND_TABS.filter((k) => k.id === 'all' || pool.some((s) => s.kind === k.id))
      .map((k) => ({ ...k, count: k.id === 'all' ? pool.length : pool.filter((s) => s.kind === k.id).length }));
    tabs('zukan-kinds', kinds, kind, (id) => { state.zukanKind = id; renderZukan(); });
    const list = pool.filter((s) => kind === 'all' || s.kind === kind).sort((a, b) => a.level - b.level);
    $('zukan').innerHTML = list.map(speciesCard).join('');
    fitArt($('zukan'));
    $('zukan-count').textContent = T('speciesTotal', { n: SPECIES.length });
  }

  function showZukan() {
    Sound.play('tap');
    renderZukan();
    show('zukan');
  }

  // ---------- 音の切り替え ----------
  function bindToggle(id, getter, setter) {
    const el = $(id);
    const sync = () => el.setAttribute('aria-pressed', String(getter()));
    sync();
    el.addEventListener('click', () => {
      setter(!getter());
      sync();
      Sound.play('tap');
    });
  }
  bindToggle('tg-bgm', () => Sound.bgm, (v) => Sound.setBgm(v));
  bindToggle('tg-se', () => Sound.se, (v) => Sound.setSe(v));
  bindToggle('tg-voice', () => Sound.voice, (v) => Sound.setVoice(v));

  // ---------- イベント ----------
  function home() {
    state.running = false;
    state.halt = false;
    state.paused = false;
    closeContinue();
    $('pause').hidden = true;
    cancelAnimationFrame(state.raf);
    Sound.play('tap');
    renderTitle();
  }

  // 全画面広告（アプリのみ）：「出発」「もう一回」「次のステージへ」「小屋へ戻る（結果・ポーズから）」「ポーズからの再開」のたびに出す
  let adBusy = false;
  async function withInterstitial(next) {
    if (adBusy) return;
    if (Ads.available) {
      adBusy = true;
      await Ads.showInterstitial(3000);
      adBusy = false;
    }
    next();
  }
  $('btn-start').addEventListener('click', () => withInterstitial(start));
  $('btn-retry').addEventListener('click', () => withInterstitial(start));
  $('btn-next-stage').addEventListener('click', () => withInterstitial(() => {
    const next = STAGES.find((s) => s.unlock === state.stage);
    if (!next) return;
    state.stage = next.id;
    try { localStorage.setItem(STAGE_KEY, next.id); } catch { /* 保存できなくても遊べる */ }
    start();
  }));
  $('btn-home').addEventListener('click', () => withInterstitial(home));
  $('btn-resume').addEventListener('click', () => { Sound.play('tap'); withInterstitial(closePause); });
  $('btn-pause-home').addEventListener('click', () => withInterstitial(home));

  // Android の戻るボタン：プレイ中は一時停止（一時停止中なら再開）、タイトル・結果画面ではアプリを閉じる
  if (plugin('App')) {
    plugin('App').addListener('backButton', () => {
      if (adBusy || Ads.showing) return;
      if (state.screen === 'title' || state.screen === 'result') plugin('App').exitApp();
      else if (state.screen === 'zukan' || state.screen === 'ranking') home();
      else if (state.screen === 'play' && !state.halt) {
        if (!$('pause').hidden) withInterstitial(closePause);
        else openPause();
      }
    });
  }

  // タイトル画面の下に、プライバシーポリシーと（EU など必要な地域では）広告の設定を出す。アプリではバージョンも出す
  $('privacy-link').href = T('privacyUrl');
  if (window.APP_VERSION && window.APP_VERSION !== 'dev') document.querySelector('.version').textContent = window.APP_VERSION;
  Ads.initDone.then(() => { if (Ads.privacyOptionsRequired) $('ad-privacy').hidden = false; });
  $('ad-privacy-link').addEventListener('click', (e) => { e.preventDefault(); Ads.showPrivacyOptions(); });
  $('btn-zukan').addEventListener('click', showZukan);
  $('btn-ranking').addEventListener('click', () => showRanking(state.stage));
  $('btn-result-ranking').addEventListener('click', () => showRanking(state.stage));
  $('btn-ranking-back').addEventListener('click', home);
  $('btn-ranking-clear').addEventListener('click', () => {
    const st = stageOf(state.rankingStage);
    if (!confirm(T('clearConfirm', { s: st.label }))) return;
    Ranking.clear(state.rankingStage);
    renderRanking();
  });
  const nameInput = $('player-name');
  nameInput.value = Ranking.getName();
  nameInput.addEventListener('input', () => Ranking.setName(nameInput.value));
  $('btn-zukan-back').addEventListener('click', home);
  $('btn-sound-test').addEventListener('click', async () => {
    $('sound-test-result').textContent = await Sound.test();
    Sound.say(T('soundTestSay'));
  });

  // ---------- 言語の切り替え ----------
  const langBtn = $('tg-lang');
  const picker = $('lang-picker');
  langBtn.textContent = `🌐 ${I18N.lang.slice(0, 2).toUpperCase()}`;
  langBtn.setAttribute('aria-label', I18N.info.name);
  $('lang-list').innerHTML = I18N.LANGS.map((l) =>
    `<button type="button" class="btn" data-lang="${l.code}" lang="${l.code}" dir="${l.dir || 'ltr'}"${l.code === I18N.lang ? ' aria-current="true"' : ''}>${l.name}</button>`).join('');
  langBtn.addEventListener('click', () => {
    Sound.play('tap');
    picker.hidden = false;
  });
  $('btn-lang-close').addEventListener('click', () => { picker.hidden = true; });
  picker.addEventListener('click', (e) => {
    if (e.target === picker) { picker.hidden = true; return; }
    const b = e.target.closest('[data-lang]');
    if (!b) return;
    Sound.play('tap');
    if (b.dataset.lang === I18N.lang) picker.hidden = true;
    else I18N.setLang(b.dataset.lang);
  });

  I18N.apply();
  renderTitle();
})();
