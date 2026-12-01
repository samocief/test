/* Písomky: stránka žiaka. Odkaz z QR kódu má tvar ?s=<skript učiteľa>&t=<test>.
 * Písomka: jeden celkový čas, žiak sa medzi otázkami voľne presúva, odpovede mení až do odovzdania a počas písania
 * nevidí, či odpovedal správne (správne odpovede v prehliadači nie sú, opravuje skript tabuľky).
 * Čas beží na serveri od ťuknutia na Začať. Skupinu (A/B) určí tabuľka učiteľa.
 * Žiak z hárka Čas má úpravu pre dyslexiu (dys): väčšie písmo a riadkovanie a tlačidlo, ktoré otázku s možnosťami prečíta nahlas.
 */
var P = { t: '', info: null, qs: null, S: null, phase: 'idle', tick: null, device: '', blurTimer: null, wake: null, poll: null, wait: null,
  deadline: 0, saveTimer: null, penalty: 0.1, hadFocus: false, hide: null, bootAt: Date.now(), lockPoll: null, lockOk: false, lockLeft: 0, startSent: false, startTimer: null,
  syncAt: 0, syncing: false, endCheck: false, toast: null };
// Mimo testu: do 1 s sa nič nedeje, do AWAY_AUTO_MS (po obnovení stránky do AWAY_RELOAD_MS) sa žiak vráti sám (učiteľ to vidí ako krátky výpadok),
// dlhšie: test sa zamkne, čas sa zastaví a pokračovať môže, až keď ho vráti učiteľ.
var AWAY_HIDDEN_MS = 1000, AWAY_AUTO_MS = 5000, AWAY_RELOAD_MS = 10000, LOCK_POLL_MS = 3000, POLL_MS = 8000, SAVE_MS = 3000, SYNC_MS = 30000, NEED_SCRIPT = '1.11';

function pShow(id) { show(id, 'p'); $('p-wrap').hidden = id === 'p-game'; }
function pFail(msg) { $('p-fail-msg').textContent = msg; pShow('p-fail'); }
function pLoading(msg) { $('p-load-msg').textContent = msg || t('common.loading'); pShow('p-load'); }
function sessKey() { return 'test-' + P.t; }
function pSave() { store(sessKey(), P.S); }
function firstName(label) { var p = String(label).split(' '); return p.length > 1 ? p.slice(1).join(' ') : label; }
function greetName(S) { return S.pupilId && /\|ucitel$/.test(S.pupilId) ? t('p.teacher') : firstName(S.name); }

async function pupilStart() {
  var s = param('s'), testId = param('t');
  try { await loadLang(param('lang') || 'sk'); } catch (e) { document.body.textContent = e.message; return; }
  applyI18n();
  if (param('preview')) { previewStart(); return; }
  if (!s || !testId) { pFail(t('p.no_link')); return; }
  API.url = scriptUrl(s); P.t = testId;
  P.device = store('device') || (Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-5));
  store('device', P.device);
  pLoading();
  pupilGuard();
  var info;
  try { info = await apiRetry('pupilInit', { t: testId }, 3); } catch (e) { pFail(errText(e)); return; }
  if (cmpVer(info.v, NEED_SCRIPT) < 0) { pFail(t('p.old_script')); return; }
  P.info = info; P.penalty = typeof info.penalty === 'number' ? info.penalty : 0.1;
  document.title = (info.title ? info.title + ' · ' : '') + t('app.title');
  pupilRoute();
}
function pupilRoute() {
  var info = P.info, saved = store(sessKey());
  dysApply(saved && saved.dys);
  if (info.state === 'closed') {
    if (saved && saved.pupilId && saved.sent) pupilResults(); else if (saved && saved.pupilId && saved.done) { P.S = saved; pupilFinish(); } else pFail(t('p.closed'));
    return;
  }
  if (saved && saved.done && !saved.sent && saved.pupilId && saved.ans) { P.S = saved; pupilFinish(); return; }   // ešte sa neodoslalo
  if (info.state === 'ready') { pupilWait(); return; }
  // Aj po odovzdaní sa prihlási znova: ak učiteľ povolil nový pokus, začne odznova, inak ostane na obrazovke odovzdaného testu.
  if (saved && saved.pupilId && saved.ans) pupilLogin(saved.pupilId, saved); else pupilNames();
}

/* ---------- čakanie, kým učiteľ alebo dozor test spustí ---------- */
function pupilWait() {
  var info = P.info;
  $('p-wait-sub').textContent = [t('p.class', { cls: info.cls }), info.title].filter(Boolean).join(' · ');
  pShow('p-wait');
  clearTimeout(P.wait);
  var tick = function () {
    api('pupilState', { t: P.t }).then(function (r) {
      if (r.state === 'ready') { P.wait = setTimeout(tick, 4000 + Math.random() * 3000); return; }
      return apiRetry('pupilInit', { t: P.t }, 3).then(function (info2) { P.info = info2; pupilRoute(); });
    }).catch(function () { P.wait = setTimeout(tick, 6000); });
  };
  P.wait = setTimeout(tick, 2500 + Math.random() * 2500);
}

/* ---------- výber mena ---------- */
function pupilNames(err) {
  var info = P.info, box = $('p-names');
  $('p-pick-cls').textContent = [t('p.class', { cls: info.cls }), info.title].filter(Boolean).join(' · ');
  box.innerHTML = '';
  var nameBtn = function (n) {
    var label = n.teacher ? t('p.teacher') : n.label;
    return el('button', { type: 'button', class: 'namebtn' + (n.teacher ? ' teacher' : ''), text: label + (n.done ? ' ✓' : ''), disabled: n.done, title: n.done ? t('p.already_done') : null, onclick: function () { pupilPick({ id: n.id, label: label }); } });
  };
  var kids = info.names.filter(function (n) { return !n.teacher; }), adults = info.names.filter(function (n) { return n.teacher; });
  kids.forEach(function (n) { box.appendChild(nameBtn(n)); });
  if (!kids.length) box.appendChild(el('p', { class: 'muted', text: t('p.no_names') }));
  if (adults.length) { box.appendChild(el('div', { class: 'sep' })); adults.forEach(function (n) { box.appendChild(nameBtn(n)); }); }
  $('p-pick-err').textContent = err || ''; $('p-pick-err').hidden = !err;
  pShow('p-pick');
}
function pupilPick(n) {
  $('p-confirm-name').textContent = n.label;
  $('p-confirm-go').onclick = function () { pupilLogin(n.id, null); };
  $('p-confirm-back').onclick = function () { pupilNames(); };
  pShow('p-confirm');
}
async function pupilLogin(pupilId, saved) {
  pLoading();
  var r;
  try { r = await apiRetry('pupilLogin', { t: P.t, p: pupilId, d: P.device }, 3); }
  catch (e) {
    if (e.code === 'done' && saved && saved.sent) { P.S = saved; pupilFinish(); return; }
    if (saved) store(sessKey(), null);
    if (e.code === 'not_started') { pupilWait(); return; }
    if (e.code === 'closed') { pFail(t('p.closed')); return; }
    if (e.code === 'done' && saved) { pFail(t('err.done')); return; }
    if (['taken', 'done', 'not_in_class'].indexOf(e.code) >= 0) { pupilNames(errText(e)); return; }
    pFail(errText(e)); return;
  }
  P.qs = r.qs;
  if (typeof r.penalty === 'number') P.penalty = r.penalty;
  var pid = r.pid || pupilId, keys = r.keys;
  // odovzdaný test, ktorý učiteľ znova otvoril (pridal čas): pokračuje s rovnakým poradím otázok a možností
  var same = saved && (!saved.done || (r.begun && !r.end)) && saved.pupilId === pid && saved.order && saved.order.length === keys.length && saved.order.every(function (k) { return keys.indexOf(k) >= 0; });
  if (same && saved.done) pupilReopenReset(saved);
  var S = P.S = same ? saved : { pupilId: pid, order: qOrder(keys, r.qs), opt: {}, ans: {}, marks: {}, idx: 0, begun: false, leaves: 0, awayAt: 0, ep: 0, lock: 0, done: false, sent: false, ended: false, why: '' };
  // Poradie možností: pri miešaní vlastné pre každého žiaka (písmená na obrazovke sa líšia od hárka Otázky).
  keys.forEach(function (k) {
    var n = r.qs[k].opts.length, o = S.opt[k];
    if (!o || o.length !== n) { var base = []; for (var i = 0; i < n; i++) base.push(i); S.opt[k] = r.shuffle === false ? base : shuffle(base); }
  });
  S.name = r.name; S.group = r.group || ''; S.total = r.total;
  if (r.dys !== undefined) S.dys = r.dys ? 1 : 0;
  dysApply(S.dys);
  // Odpovede uložené na serveri (písal na inom zariadení a učiteľ ho odomkol) doplnia tie, ktoré tu nie sú.
  if (r.ans) Object.keys(r.ans).forEach(function (k) { if (S.ans[k] === undefined && keys.indexOf(k) >= 0) S.ans[k] = r.ans[k]; });
  (r.marks || []).forEach(function (k) { if (keys.indexOf(k) >= 0 && S.marks[k] === undefined) S.marks[k] = 1; });
  S.leaves = Math.max(S.leaves || 0, r.leaves || 0);
  S.ep = Math.max(S.ep || 0, r.ep || 0);
  if (r.begun) { S.begun = true; P.deadline = Date.now() + r.left; S.ad = r.ad || 0; } else S.begun = false;
  pSave();
  if (S.done) { pupilFinish(); return; }
  if (S.begun) {
    if (r.end) { S.ended = true; S.done = true; S.why = 'ended'; S.awayAt = 0; pSave(); pupilFinish(); return; }
    // zamknutý na serveri (napr. obnovil stránku počas čakania na učiteľa): ostáva zamknutý
    if (r.lock) { S.awayAt = 0; S.lock = 1; pSave(); pupilGame(false, r.left || 0); return; }
    S.lock = 0;
    pupilGame(true); return;
  }
  pupilIntro();
}
function pupilIntro() {
  var S = P.S, go = $('p-intro-go');
  $('p-intro-hello').textContent = t('p.hello', { name: greetName(S) });
  $('p-intro-sub').textContent = [P.info.title, S.group ? t('p.group', { g: S.group }) : ''].filter(Boolean).join(' · ');
  $('p-intro-n').innerHTML = esc(t('p.intro_n', { n: S.order.length, min: S.total })).replace(/\*(.+?)\*/g, '<b>$1</b>');
  $('p-intro-text').hidden = !S.order.some(function (k) { return P.qs[k] && P.qs[k].text && !P.qs[k].num; });
  $('p-intro-num').hidden = !S.order.some(function (k) { return P.qs[k] && P.qs[k].num; });
  $('p-intro-leave').textContent = t('p.rule_leave', { pct: Math.round(P.penalty * 100) });
  $('p-intro-wake').textContent = t('wakeLock' in navigator ? 'p.rule_lock' : 'p.rule_lock_old');
  $('p-intro-speak').hidden = !(S.dys && TTS.ok);
  $('p-intro-err').hidden = true;
  go.disabled = false; go.textContent = t('p.start');
  go.onclick = async function () {
    if (!P.preview && winSmallVsScreen()) { $('p-intro-err').textContent = t('p.small_start'); $('p-intro-err').hidden = false; return; }
    $('p-intro-err').hidden = true;
    go.disabled = true; go.textContent = t('common.loading');
    var r;
    try { r = await apiRetry('pupilBegin', { t: P.t, p: S.pupilId, d: P.device }, 3); }
    catch (e) { go.disabled = false; go.textContent = t('p.start'); $('p-intro-err').textContent = errText(e); $('p-intro-err').hidden = false; return; }
    S.begun = true; S.leaves = Math.max(S.leaves || 0, r.leaves || 0); S.ep = Math.max(S.ep || 0, r.ep || 0); if (r.total) S.total = r.total; S.ad = r.ad || 0; P.deadline = Date.now() + r.left; S.idx = 0; pSave();
    pupilGame(false);
  };
  pShow('p-intro');
}

/* ---------- písanie testu ---------- */
function curKey() { return P.S.order[P.S.idx]; }
function pupilGame(afterReload, lockLeft) {
  pShow('p-game');
  P.phase = 'test'; P.syncAt = Date.now(); P.endCheck = false;
  pupilQuestion();
  clearInterval(P.tick); P.tick = setInterval(pupilTimer, 250);
  if (typeof lockLeft === 'number') { pupilLocked(lockLeft, true); return; }
  pupilWake();
  // Stránka bola počas písania zatvorená alebo obnovená: do pár sekúnd sa pokračuje, inak sa test zamkne.
  if (afterReload && P.S.awayAt) pupilCheckAway(true);
  if (P.phase === 'test') pupilTimer();
}
function pupilQuestion(keepScroll) {
  var S = P.S, k = curKey(), q = P.qs[k], last = S.idx + 1 >= S.order.length;
  $('g-name').textContent = t('p.question_n', { n: S.idx + 1 });
  $('g-i').textContent = S.idx + 1; $('g-n').textContent = S.order.length;
  $('g-q').textContent = q.q;
  if (!keepScroll) speakStop();   // vlajka ani návrat z prehľadu odovzdania čítanie nezastavia
  $('g-speak').hidden = !(S.dys && TTS.ok);
  var img = $('g-img'), ibox = $('g-imgbox');
  if (q.img) { if (img.getAttribute('src') !== q.img) img.src = q.img; ibox.hidden = false; img.onerror = function () { ibox.hidden = true; }; }
  else { ibox.hidden = true; img.removeAttribute('src'); }
  pupilOpts();
  var fl = $('g-flag'); fl.classList.toggle('on', !!S.marks[k]); fl.setAttribute('aria-pressed', S.marks[k] ? 'true' : 'false');
  $('g-prev').disabled = S.idx === 0;
  $('g-btn').textContent = last ? t('p.submit') : t('p.next_short') + ' ›';
  $('g-btn').classList.toggle('primary', !last || pupilAnswered() === S.order.length);
  if (!keepScroll) $('g-scroll').scrollTop = 0;
  pupilNav(); pupilMeters();
  // na počítači sa do políčka dá písať hneď; na telefóne nie, klávesnica by zakryla otázku aj obrázok
  if (q.text && !keepScroll && window.matchMedia && matchMedia('(pointer: fine)').matches) setTimeout(function () { if (P.phase === 'test' && curKey() === k) txtInp(q).focus(); }, 0);
}
// Možnosti v poradí žiaka; písmená A, B, C… sú podľa toho, ako ich vidí on. Otázka s dopisovaním má namiesto nich políčko.
function pupilOpts() {
  var S = P.S, k = curKey(), q = P.qs[k], box = $('g-opts');
  box.innerHTML = '';
  box.hidden = !!q.text; $('g-text').hidden = !q.text;
  if (q.text) {
    // dlhšia odpoveď (najmenšia dĺžka v stĺpci Extra, od 1.18): viacriadkové políčko s počítadlom znakov
    var inp = txtInp(q), v = typeof S.ans[k] === 'string' ? S.ans[k] : '';
    $('g-input').hidden = !!q.min; $('g-area').hidden = !q.min;
    if (inp.dataset.k !== k || document.activeElement !== inp) { inp.value = v; inp.dataset.k = k; }
    pupilCnt(q, v);
    // číselná otázka: klávesnica s číslicami (so zápornou správnou hodnotou celá, kvôli mínusu) a náhľad prečítaného čísla
    inp.inputMode = q.num && !q.neg ? 'decimal' : 'text';
    inp.placeholder = t(q.num ? 'p.num_ph' : q.min ? 'p.long_ph' : 'p.text_ph');
    pupilNumPrev(q, v);
    $('g-msg').textContent = v ? t('p.ans_saved') : t('p.write');
    return;
  }
  S.opt[k].forEach(function (oi, pos) {
    var sel = S.ans[k] === oi;
    box.appendChild(el('li', {}, [el('button', { type: 'button', class: 'opt' + (sel ? ' sel' : ''), 'aria-pressed': sel ? 'true' : 'false', onclick: function () { pupilAnswer(oi); } },
      [el('span', { class: 'lt', text: LETTERS[pos] }), el('span', { class: 'tx', text: q.opts[oi] })])]));
  });
  $('g-msg').textContent = S.ans[k] !== undefined ? t('p.ans_saved') : t('p.pick');
}
function pupilNav() {
  var S = P.S, box = $('g-nav'); box.innerHTML = '';
  S.order.forEach(function (k, i) {
    var has = S.ans[k] !== undefined, mk = !!S.marks[k];
    box.appendChild(el('button', { type: 'button', class: 'qn' + (has ? ' has' : '') + (mk ? ' mk' : '') + (i === S.idx ? ' cur' : ''), text: String(i + 1),
      'aria-label': t('p.nav_item', { n: i + 1 }) + ', ' + t(has ? 'p.nav_has' : 'p.nav_none') + (mk ? ', ' + t('p.nav_marked') : ''), 'aria-current': i === S.idx ? 'true' : null,
      onclick: function () { pupilGo(i); } }));
  });
  var cur = box.children[S.idx];
  if (cur) { var l = cur.offsetLeft - box.clientWidth / 2 + cur.offsetWidth / 2; box.scrollLeft = Math.max(0, l); }
}
// Políčko na odpoveď: pri najmenšej dĺžke odpovede viacriadkové, inak jeden riadok.
function txtInp(q) { return $(q && q.min ? 'g-area' : 'g-input'); }
// Počítadlo znakov pri otázke s najmenšou dĺžkou odpovede: rátajú sa len písmená a číslice (ako pri hodnotení).
function pupilCnt(q, v) {
  var box = $('g-cnt');
  if (!q.min) { box.hidden = true; return; }
  var n = ansLen(v), ok = n >= q.min;
  box.textContent = t(ok ? 'p.min_ok' : 'p.min_left', { n: n, min: q.min });
  box.className = 'ncnt' + (ok ? ' ok' : ''); box.hidden = false;
}
function pupilGo(i) { var S = P.S; if (i < 0 || i >= S.order.length) return; S.idx = i; pSave(); pupilQuestion(); }
function pupilAnswered() { var S = P.S; return S.order.filter(function (k) { return S.ans[k] !== undefined; }).length; }
// Pod políčkom číselnej otázky: ako test číslo prečítal („= 750 000 000“), aby žiak videl, či nespravil chybu v nulách.
function pupilNumPrev(q, v) {
  var box = $('g-num');
  if (!q.num || !v) { box.hidden = true; return; }
  var x = numParse(v);
  box.textContent = x === null ? t('p.num_bad') : t('p.num_is', { v: numFmt(x) });
  box.className = 'nprev' + (x === null ? ' bad' : ''); box.hidden = false;
}
// Písanie odpovede: ukladá sa priebežne, prázdne políčko = bez odpovede.
function pupilType() {
  if (P.phase !== 'test' || $('p-game').hidden) return;
  var S = P.S, k = curKey(), q = P.qs[k], inp = txtInp(q);
  if (inp.dataset.k !== k) return;
  var v = inp.value.replace(/\s+/g, ' ').trim().slice(0, q.min ? 500 : 100), had = S.ans[k] !== undefined;
  if (v) S.ans[k] = v; else delete S.ans[k];
  pSave();
  pupilNumPrev(q, v); pupilCnt(q, v);
  $('g-msg').textContent = v ? t('p.ans_saved') : t('p.write');
  if (had !== !!v) { pupilNav(); if (S.idx + 1 >= S.order.length) $('g-btn').classList.toggle('primary', pupilAnswered() === S.order.length); }
  pupilMeters(); pupilQueueSave();
}
// Ťuknutie na možnosť ju vyberie, ťuknutie na vybranú odpoveď ju zruší.
function pupilAnswer(oi) {
  if (P.phase !== 'test' || $('p-game').hidden) return;
  var S = P.S, k = curKey();
  if (S.ans[k] === oi) delete S.ans[k]; else S.ans[k] = oi;
  pSave();
  pupilOpts();
  if (S.idx + 1 >= S.order.length) $('g-btn').classList.toggle('primary', pupilAnswered() === S.order.length);
  pupilNav(); pupilMeters(); pupilQueueSave();
}
function pupilFlag() {
  var S = P.S, k = curKey();
  if (S.marks[k]) delete S.marks[k]; else S.marks[k] = 1;
  pSave(); pupilQuestion(true); pupilQueueSave();
}
// Dve časomiery: zostávajúci čas a zostávajúce otázky. Obe ubúdajú; keď je pás otázok kratší než pás času, žiak stíha.
function fmtClock(sec) { sec = Math.max(0, Math.ceil(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
function pupilMeters() {
  var S = P.S, total = ((S.total || 1) + (S.ad || 0)) * 60, left = Math.max(0, (P.deadline - Date.now()) / 1000), n = S.order.length, done = pupilAnswered();
  $('m-time-v').textContent = fmtClock(left);
  $('m-time').querySelector('.bar > i').style.width = Math.min(100, left / total * 100) + '%';
  $('m-tips-v').textContent = done + '/' + n;
  $('m-tips').querySelector('.bar > i').style.width = (n ? (n - done) / n * 100 : 0) + '%';
  $('s-time').textContent = fmtClock(left);
}
function pupilTimer() {
  if (P.phase !== 'test') return;
  var S = P.S;
  // Návrat do testu sa kontroluje aj tu: niektoré telefóny po prepnutí aplikácie nepošlú udalosť o návrate.
  if (S.awayAt && !document.hidden) { pupilCheckAway(false); if (P.phase !== 'test') return; }
  // Systémové okno cez stránku (asistent, vyhľadávanie z obrazovky) môže zobrať stránke zameranie bez udalosti blur.
  if (document.hasFocus()) P.hadFocus = true;
  else if (P.hadFocus && !document.hidden && !S.awayAt) pupilBlur();
  pupilSize(); if (P.phase !== 'test') return;
  pupilMeters();
  if (P.deadline - Date.now() <= 0 && !S.awayAt) { pupilTimeUp(); return; }
  if (Date.now() - P.syncAt > SYNC_MS && !document.hidden) pupilSync();
}
// Čas vypršal: ešte sa opýta servera, či mu učiteľ nepridal čas (najviac 6 s), až potom test odovzdá.
function pupilTimeUp() {
  if (P.endCheck) return;
  P.endCheck = true;
  var S = P.S, over = function () { if (P.phase !== 'test' || !P.endCheck) return; P.endCheck = false; S.done = true; S.why = 'time'; pSave(); pupilFinish(); };
  var limit = setTimeout(over, 6000);
  api('pupilState', { t: P.t, p: S.pupilId, d: P.device }).then(function (r) {
    clearTimeout(limit);
    var me = r.me || {};
    if (P.phase === 'test' && typeof me.left === 'number' && me.left > 1500 && !me.done && !me.end) { P.endCheck = false; pupilTime(me); return; }
    if (me.done || me.end) { pupilTime(me); if (P.phase !== 'test') return; }
    over();
  }).catch(function () { clearTimeout(limit); over(); });
}
// Priebežne (každých SYNC_MS) zistí zostávajúci čas zo servera: učiteľ mohol pridať čas alebo test ukončiť.
function pupilSync() {
  if (P.syncing) return;
  P.syncing = true; P.syncAt = Date.now();
  api('pupilState', { t: P.t, p: P.S.pupilId, d: P.device }).then(function (r) { P.syncing = false; pupilTime(r.me || {}); })
    .catch(function () { P.syncing = false; });
}
// Odpoveď servera so zostávajúcim časom (pupilState, pupilSave): posunie koniec, ak sa líši, a ohlási pridaný čas.
function pupilTime(r) {
  var S = P.S;
  if (!S || P.phase !== 'test' || !r) return;
  P.syncAt = Date.now();
  if ((r.end || r.done) && !S.done) { S.ended = true; S.done = true; S.why = 'ended'; if (r.done) S.sent = true; S.awayAt = 0; pSave(); pupilFinish(); return; }
  if (typeof r.left !== 'number') return;
  var add = (r.ad || 0) - (S.ad || 0), end = Date.now() + r.left;
  if (Math.abs(end - P.deadline) > 3000 || add) P.deadline = end;
  if (add) { S.ad = r.ad || 0; pSave(); if (add > 0) pupilToast(t('p.time_added', { n: add })); }
  pupilMeters();
}
function pupilToast(msg) {
  var b = $('p-toast');
  b.textContent = msg; b.hidden = false;
  clearTimeout(P.toast); P.toast = setTimeout(function () { b.hidden = true; }, 7000);
}
// Priebežné ukladanie na server: pri výmene zariadenia sa odpovede nestratia a učiteľ vidí, koľko má žiak hotovo.
function pupilQueueSave() { clearTimeout(P.saveTimer); P.saveTimer = setTimeout(pupilSaveNow, SAVE_MS); }
function pupilSaveNow() {
  clearTimeout(P.saveTimer); P.saveTimer = null;
  var S = P.S; if (!S || S.done) return;
  api('pupilSave', { t: P.t, p: S.pupilId, d: P.device, ans: S.ans, mk: Object.keys(S.marks) }).then(pupilTime).catch(function () {});
}
// Pred odovzdaním: ktoré otázky sú bez odpovede a ktoré sú označené. Čas medzitým beží ďalej.
function pupilAskSubmit() {
  var S = P.S, miss = [], marked = [];
  speakStop();
  S.order.forEach(function (k, i) { if (S.ans[k] === undefined) miss.push(i); if (S.marks[k]) marked.push(i); });
  $('s-sum').textContent = t('p.sum_done', { done: S.order.length - miss.length, n: S.order.length });
  var list = function (box, idx) {
    box.innerHTML = '';
    idx.forEach(function (i) { var k = S.order[i]; box.appendChild(el('button', { type: 'button', class: 'qn' + (S.ans[k] !== undefined ? ' has' : '') + (S.marks[k] ? ' mk' : ''), text: String(i + 1), onclick: function () { pShow('p-game'); pupilGo(i); } })); });
  };
  list($('s-miss'), miss); $('s-miss-row').hidden = !miss.length;
  list($('s-marked'), marked); $('s-marked-row').hidden = !marked.length;
  $('s-go').onclick = function () { S.done = true; S.why = ''; pSave(); pupilFinish(); };
  $('s-back').onclick = function () { pShow('p-game'); pupilQuestion(true); };
  pShow('p-submit');
  pupilMeters();
}

/* ---------- stráženie odchodu z testu ---------- */
// Mimo testu = skrytá stránka (iná karta alebo aplikácia, zamknutý telefón), zatvorená alebo obnovená stránka, iné okno, zmenšené okno.
// Do 1 s sa nič nedeje. Do AWAY_AUTO_MS sa žiak vráti sám a učiteľ vidí len krátky výpadok. Dlhšie: test sa zamkne, čas sa zastaví
// od chvíle odchodu a žiaka vráti učiteľ (bez trestu, so strhnutím, alebo mu test ukončí). Stráži sa celý čas písania.
function pupilGuard() {
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { speakStop(); awayStart('tab'); return; }
    pupilCheckAway(false); pupilWake();
    if (P.poll) pupilPoll();
    if (P.phase === 'lock' && P.lockOk) pupilLockPoll();
  });
  window.addEventListener('pagehide', function () { awayStart('tab'); });
  window.addEventListener('pageshow', function () { if (!document.hidden) pupilCheckAway(false); });
  window.addEventListener('blur', pupilBlur);
  window.addEventListener('resize', pupilSize);
  window.addEventListener('focus', function () { if (!document.hidden) pupilCheckAway(false); });
  $('p-blur').onclick = function () { window.focus(); };
}
// Obrazovka počas písania nezhasne sama (zhasnutie zo šetrenia batérie by sa rátalo ako odchod).
function pupilWake() {
  if (P.phase !== 'test' || document.hidden || !('wakeLock' in navigator) || (P.wake && !P.wake.released)) return;
  navigator.wakeLock.request('screen').then(function (w) {
    if (P.phase !== 'test') { w.release().catch(function () {}); return; }
    P.wake = w;
  }).catch(function () {});
}
function pupilWakeOff() { if (P.wake) { P.wake.release().catch(function () {}); P.wake = null; } }

/* ---------- zmenšené okno ---------- */
// Rozdelená obrazovka, plávajúce okno alebo zmenšený prehliadač. Stránka zostáva viditeľná a často aj so zameraním,
// takže to udalosti o odchode nezachytia; stráži sa preto plocha okna.
// Plocha vo fyzických pixeloch: priblíženie stránky (Ctrl +) ju nemení a otočenie telefónu takmer tiež.
function winArea() { var d = document.documentElement, r = window.devicePixelRatio || 1; return d.clientWidth * d.clientHeight * r * r; }
// Okno je oproti obrazovke malé (napr. polovica rozdelenej obrazovky už pred začiatkom alebo po obnovení stránky).
// Na telefóne a tablete sa porovnáva viditeľná časť stránky, na počítači celé okno prehliadača (nie maximalizované okno ešte prejde).
function winSmallVsScreen() {
  var s = window.screen; if (!s || !s.width || !s.height) return false;
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) {
    var d = document.documentElement; return d.clientWidth * d.clientHeight < 0.55 * s.width * s.height;
  }
  if (!window.outerWidth || !window.outerHeight) return false;
  return window.outerWidth * window.outerHeight < 0.6 * (s.availWidth || s.width) * (s.availHeight || s.height);
}
// Okno sa počas testu zmenšilo pod 70 % najväčšej plochy, akú malo (lišta prehliadača na telefóne uberie len okolo 10 %).
function winTooSmall() {
  var S = P.S, a = winArea();
  if (a > (S.maxArea || 0)) { S.maxArea = a; pSave(); }
  return a < 0.7 * S.maxArea || winSmallVsScreen();
}
// Malé okno zakryje test hneď a ráta sa ako výpadok; keď sa okno zväčší, žiak je späť.
function pupilSize() {
  if (P.phase !== 'test' || document.hidden || !P.S || P.preview) return;
  var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;   // klávesnica telefónu zmenší okno
  var small = winTooSmall();
  $('p-small').hidden = !small;
  if (small) awayStart('small');
  else if (P.S.awayAt && P.S.awayWhy === 'small') pupilCheckAway(false);
}
// Iné okno (stránka je vidno, ale nemá zameranie): zakryje sa a ráta sa ako výpadok.
function pupilBlur() {
  if (P.phase !== 'test' || document.hidden) return;
  awayStart('win');
}

/* ---------- výpadok: začiatok, návrat, zamknutie ---------- */
// Server sa hneď dozvie, že žiak je mimo testu (učiteľ ho vidí v prehľade), a potom, či sa vrátil sám, alebo sa test zamkol.
function awaySend(ph, ep, why, ms) {
  var S = P.S, d = { t: P.t, p: S.pupilId, d: P.device, ph: ph, ep: ep, why: why, ms: Math.round(ms || 0) };
  if (ph === 'lock') { d.ans = S.ans; d.mk = Object.keys(S.marks); }
  return api('pupilAway', d, ph === 'start' ? { keepalive: true } : null);
}
function awayStartSend() { var S = P.S; P.startSent = true; awaySend('start', S.ep, S.awayWhy).catch(function () {}); }
// why: tab = skrytá stránka, win = iné okno, small = zmenšené okno. Jeden výpadok môže spustiť viac strážcov naraz: ráta sa raz.
function awayStart(why) {
  var S = P.S; if (!S || P.phase !== 'test' || P.preview) return;
  if (why === 'win') $('p-blur').hidden = false;
  if (S.awayAt) {
    // iné okno → iná aplikácia: skrytá stránka má prednosť (časovače v nej nemusia bežať)
    if (why === 'tab' && S.awayWhy !== 'tab') { S.awayWhy = 'tab'; pSave(); if (!P.startSent) awayStartSend(); }
    return;
  }
  S.awayAt = Date.now(); S.ep = (S.ep || 0) + 1; S.awayWhy = why; pSave();
  P.startSent = false; clearTimeout(P.startTimer); clearTimeout(P.blurTimer);
  if (P.saveTimer) pupilSaveNow();
  if (why === 'tab') { awayStartSend(); return; }
  // stránka je vidno a časovače bežia: o 1 s to uvidí učiteľ, o AWAY_AUTO_MS sa test zamkne
  P.startTimer = setTimeout(function () { if (S.awayAt && !P.startSent) awayStartSend(); }, AWAY_HIDDEN_MS);
  P.blurTimer = setTimeout(function () { if (P.phase === 'test' && S.awayAt && !awayIsBack()) pupilLock(S.awayWhy, Date.now() - S.awayAt, S.ep); }, AWAY_AUTO_MS);
}
function awayIsBack() {
  var S = P.S;
  if (document.hidden) return false;
  if (S.awayWhy === 'win' && !document.hasFocus()) return false;
  if (S.awayWhy === 'small' && winTooSmall()) return false;
  return true;
}
// Návrat do testu. Krátky výpadok sa len zapíše, dlhší test zamkne. Po obnovení stránky sa ráta čas do jej načítania.
function pupilCheckAway(afterReload) {
  var S = P.S; if (!S || !S.awayAt || P.phase !== 'test') return;
  if (!afterReload && !awayIsBack()) return;
  var dt = Math.max(0, (afterReload ? P.bootAt : Date.now()) - S.awayAt), why = afterReload ? 'reload' : S.awayWhy, ep = S.ep;
  clearTimeout(P.startTimer); clearTimeout(P.blurTimer); $('p-blur').hidden = true;
  if (!winTooSmall()) $('p-small').hidden = true;
  S.awayAt = 0; pSave();
  if (dt < (afterReload ? AWAY_RELOAD_MS : AWAY_AUTO_MS)) {
    if (P.startSent || afterReload || dt >= AWAY_HIDDEN_MS) awaySend('back', ep, why, dt).catch(function () {});
    P.startSent = false;
    return;
  }
  pupilLock(why, dt, ep);
}
// Test sa zamkne: čas stojí od chvíle odchodu a odpovede sa nedajú meniť, kým žiaka nevráti učiteľ.
function pupilLock(why, ms, ep) {
  var S = P.S; if (P.phase !== 'test') return;
  clearTimeout(P.startTimer); clearTimeout(P.blurTimer); $('p-blur').hidden = true; $('p-small').hidden = true;
  S.awayAt = 0; S.lock = 1; pSave();
  pupilLocked(P.deadline - Date.now() + ms, false);
  var send = function (n) {
    awaySend('lock', ep, why, ms).then(pupilLockState).catch(function (e) {
      if (e && e.code === 'not_logged') { pFail(t('err.not_logged')); return; }
      if (P.phase === 'lock') P.lockPoll = setTimeout(function () { send(n + 1); }, Math.min(10000, 2000 + n * 1000));
    });
  };
  send(0);
}
// Obrazovka zamknutého testu so zastaveným časom. ok = server zámok potvrdil, čaká sa už len na učiteľa.
function pupilLocked(left, ok) {
  P.phase = 'lock'; P.lockOk = !!ok; P.lockLeft = Math.max(0, left || 0);
  speakStop();
  pupilWakeOff(); clearTimeout(P.lockPoll);
  $('p-lock-time').textContent = t('p.lock_time', { time: fmtClock(P.lockLeft / 1000) });
  pShow('p-lock');
  if (ok) pupilLockPollStart();
}
// Odpoveď servera počas zámku: stále zamknutý, vrátený učiteľom, alebo test ukončený.
function pupilLockState(r) {
  if (P.phase !== 'lock' || !r) return;
  var S = P.S;
  if (r.done || r.end) { S.ended = true; S.done = true; S.why = 'ended'; if (r.done) S.sent = true; pSave(); pupilFinish(); return; }
  if (r.lock) {
    P.lockOk = true;
    if (typeof r.left === 'number') { P.lockLeft = Math.max(0, r.left); $('p-lock-time').textContent = t('p.lock_time', { time: fmtClock(P.lockLeft / 1000) }); }
    pupilLockPollStart(); return;
  }
  // vrátený do testu: pokračuje so zvyšným časom; ak učiteľ strhol body, dozvie sa to
  var pen = (r.leaves || 0) > (S.leaves || 0);
  S.leaves = Math.max(S.leaves || 0, r.leaves || 0); S.lock = 0; if (typeof r.ad === 'number') S.ad = r.ad; pSave();
  if (typeof r.left === 'number') P.deadline = Date.now() + r.left;
  P.syncAt = Date.now();
  P.phase = 'test'; P.lockOk = false; P.startSent = false;
  pupilWake();
  if (pen) {
    $('p-left-msg').textContent = t('p.left_msg', { pct: Math.round(P.penalty * 100) });
    $('p-left-go').onclick = function () { pShow('p-game'); pupilQuestion(true); };
    pShow('p-left');
  } else { pShow('p-game'); pupilQuestion(true); }
  pupilTimer();
}
function pupilLockPollStart() { clearTimeout(P.lockPoll); P.lockPoll = setTimeout(pupilLockPoll, LOCK_POLL_MS * (0.8 + Math.random() * 0.4)); }
function pupilLockPoll() {
  clearTimeout(P.lockPoll); P.lockPoll = null;
  if (P.phase !== 'lock' || !P.lockOk) return;
  api('pupilState', { t: P.t, p: P.S.pupilId, d: P.device }).then(function (r) {
    if (P.phase !== 'lock') return;
    var me = r.me || {};
    if (me.gone) { pFail(t('err.not_logged')); return; }
    // test medzitým uzavretý: odovzdá sa, čo má
    if (r.state === 'closed' && !me.done) { var S = P.S; S.ended = true; S.done = true; S.why = 'ended'; pSave(); pupilFinish(); return; }
    pupilLockState(me);
  }).catch(function () { pupilLockPollStart(); });
}

/* ---------- odovzdanie a čakanie na výsledky ---------- */
function pupilFinish() {
  P.phase = 'idle'; pupilWakeOff(); speakStop(); clearInterval(P.tick); clearTimeout(P.saveTimer); clearTimeout(P.blurTimer); $('p-blur').hidden = true;
  clearTimeout(P.lockPoll); P.lockPoll = null; clearTimeout(P.startTimer);
  $('p-small').hidden = true;
  var S = P.S;
  S.lock = 0; S.awayAt = 0; pSave();
  $('p-end-title').textContent = S.why === 'time' ? t('p.end_time') : S.ended ? t('p.end_ended') : t('p.end_done', { name: greetName(S) });
  $('p-end-ended').hidden = !S.ended;
  $('p-end-time').hidden = S.why !== 'time';
  $('p-end-n').textContent = t('p.end_n', { done: S.order.filter(function (k) { return S.ans[k] !== undefined; }).length, n: S.order.length });
  pShow('p-end');
  pupilSend(0);
}
function pupilSend(attempt) {
  var S = P.S, st = $('p-end-status'), again = $('p-end-retry');
  if (S.sent) {
    st.className = 'ok'; st.textContent = t('p.sent'); again.hidden = true; $('p-end-wait').hidden = false;
    if (P.preview) { pupilResults(); return; }
    pupilPollStart(); return;
  }
  st.className = 'muted'; st.innerHTML = '<span class="spin"></span>' + esc(t('p.sending')); again.hidden = true;
  api('pupilSubmit', { t: P.t, p: S.pupilId, d: P.device, ans: S.ans, leaves: S.leaves || 0, ended: !!S.ended }).then(function () {
    S.sent = true; pSave();
    pupilSend(0);
  }).catch(function (e) {
    if (attempt < 5 && ['network', 'http', 'bad_response', 'busy', 'server'].indexOf(e.code) >= 0) {
      st.textContent = t('p.send_retry'); setTimeout(function () { pupilSend(attempt + 1); }, 1500 * (attempt + 1)); return;
    }
    st.className = 'bad'; st.textContent = t('p.send_failed', { msg: errText(e) });
    again.hidden = false; again.onclick = function () { pupilSend(0); };
  });
}
function pupilPollStart() { clearTimeout(P.poll); P.poll = setTimeout(pupilPoll, POLL_MS * (0.6 + Math.random() * 0.8)); }
function pupilPoll() {
  clearTimeout(P.poll); P.poll = null;
  if (document.hidden) { pupilPollStart(); return; }
  var S = P.S, me = S && S.pupilId && S.sent ? { t: P.t, p: S.pupilId, d: P.device } : { t: P.t };
  api('pupilState', me).then(function (r) {
    if (r.state === 'closed') { pupilResults(); return; }
    // učiteľ pridal čas po odovzdaní: test sa znova otvorí
    var m = r.me;
    if (m && !m.gone && !m.done && !m.end && typeof m.left === 'number') { pupilReopen(); return; }
    pupilPollStart();
  }).catch(function () { pupilPollStart(); });
}
function pupilReopenReset(S) { S.done = false; S.sent = false; S.why = ''; S.ended = false; S.awayAt = 0; S.lock = 0; }
// Návrat do znova otvoreného testu: odpovede ostali v prehliadači, čas sa spustí na serveri (pupilBegin).
async function pupilReopen() {
  var S = P.S, r;
  if (!P.qs) { pupilLogin(S.pupilId, S); return; }   // stránka bola medzitým obnovená: otázky načíta prihlásenie
  pLoading();
  try { r = await apiRetry('pupilBegin', { t: P.t, p: S.pupilId, d: P.device }, 3); }
  catch (e) { if (e.code === 'done') { pShow('p-end'); pupilPollStart(); return; } pFail(errText(e)); return; }
  pupilReopenReset(S);
  S.leaves = Math.max(S.leaves || 0, r.leaves || 0); S.ep = Math.max(S.ep || 0, r.ep || 0); S.ad = r.ad || 0;
  if (r.total) S.total = r.total;
  P.deadline = Date.now() + r.left; pSave();
  pupilGame(false);
  pupilToast(t('p.reopened'));
}

/* ---------- výsledky po uzavretí testu ---------- */
async function pupilResults() {
  clearTimeout(P.poll); P.poll = null;
  var saved = P.S || store(sessKey()) || {};
  pLoading(t('p.loading_results'));
  var R;
  try { R = await apiRetry('pupilResult', { t: P.t, p: saved.pupilId, d: P.device }, 3); }
  catch (e) {
    if (e.code === 'review_over') { pupilReviewOver(); return; }
    pFail(e.code === 'no_result' || e.code === 'not_logged' ? t('p.no_result') : errText(e)); return;
  }
  if (R.dys !== undefined) dysApply(R.dys);
  $('r-title').textContent = R.name;
  $('r-sub').textContent = [R.title, t('p.class', { cls: R.cls }), R.group ? t('p.group', { g: R.group }) : ''].filter(Boolean).join(' · ');
  $('r-pct').textContent = fmtPct(R.pct);
  $('r-points').textContent = t('p.res_points', { ok: ptsFmt(R.ok), n: R.n });
  $('r-penalty').textContent = R.leaves > 0 ? t('p.res_penalty', { pct: Math.round((R.penalty || P.penalty) * 100) }) : '';
  $('r-penalty').hidden = !(R.leaves > 0);
  var list = $('r-list'); list.innerHTML = '';
  $('r-only').hidden = R.reveal === 'all';
  if (R.reveal === 'all') {
    // v poradí, v akom ich žiak písal, a s jeho poradím možností
    var order = saved.order && saved.order.length === R.keys.length && saved.order.every(function (k) { return R.keys.indexOf(k) >= 0; }) ? saved.order : R.keys;
    order.forEach(function (k, i) {
      var q = R.qs[k], a = R.ans[k], st = R.st && R.st[k] ? R.st[k] : gradeAns(q, a), good = st === 'ok', vd = q.void;
      var opt = saved.opt && saved.opt[k] && saved.opt[k].length === q.opts.length ? saved.opt[k] : q.opts.map(function (x, j) { return j; });
      var ul = el('ul');
      var stText = good ? t('p.res_good') : st === 'none' ? t('p.res_none') : st === 'review' ? t('p.res_review') : st === 'part' ? t('p.res_part', { p: t('common.pts', { v: ptsFmt(R.pts ? R.pts[k] : 0) }) }) : t('p.res_bad');
      // anulovaná otázka: plný bod pre všetkých alebo sa nepočíta (správna odpoveď sa ukáže aj tak)
      if (vd) stText = t('p.res_void_' + vd);
      if (q.num) {
        var x = numParse(a), shown = x === null ? a : numFmt(x);
        if (st !== 'none') ul.appendChild(el('li', { class: good ? 'right' : st === 'part' ? 'part' : 'wrong' }, [el('b', { text: '#' }), el('span', { text: shown }),
          el('span', { class: 'why', text: good ? t('p.res_yours_ok') : t('p.res_yours_pts', { p: t('common.pts', { v: ptsFmt(R.pts ? R.pts[k] : 0) }) }) })]));
        if (!good) ul.appendChild(el('li', { class: 'right' }, [el('b', { text: '✓' }), el('span', { text: q.ok }), el('span', { class: 'why', text: t('p.res_correct') })]));
        list.appendChild(el('li', { class: 'rq ' + (vd ? 'void' : good ? 'hit' : st === 'part' ? 'part' : 'miss') }, [
          el('div', { class: 'qq' }, [el('small', { text: t('p.question_n', { n: i + 1 }) + ' · ' + stText }), q.q]),
          q.img ? qImage(q.img) : null, ul]));
        return;
      }
      if (q.text) {
        if (st !== 'none') ul.appendChild(el('li', { class: good ? 'right' : st === 'review' ? 'rev' : 'wrong' }, [el('b', { text: '✎' }), el('span', { text: a }),
          el('span', { class: 'why', text: good ? t('p.res_yours_ok') : st === 'review' ? t('p.res_yours_rev') : t('p.res_yours') })]));
        // prázdny stĺpec Správna (od 1.18): „uznáva sa každá odpoveď (s aspoň … znakmi)“
        if (!good) ul.appendChild(el('li', { class: 'right' }, [el('b', { text: '✓' }), el('span', { text: q.any ? anyText(q) : (q.acc || []).join(', ') }), q.any ? null : el('span', { class: 'why', text: t('p.res_correct') })]));
        list.appendChild(el('li', { class: 'rq ' + (vd ? 'void' : good ? 'hit' : st === 'review' ? 'rev' : 'miss') }, [
          el('div', { class: 'qq' }, [el('small', { text: t('p.question_n', { n: i + 1 }) + ' · ' + stText }), q.q]),
          q.img ? qImage(q.img) : null, ul]));
        return;
      }
      opt.forEach(function (oi, pos) {
        var right = q.any ? oi === a : oi === q.ok;   // prázdny stĺpec Správna: správna je každá možnosť
        var cls = right ? 'right' : oi === a ? 'wrong' : '';
        var why = right && oi === a ? t('p.res_yours_ok') : right ? t('p.res_correct') : oi === a ? t('p.res_yours') : '';
        ul.appendChild(el('li', { class: cls }, [el('b', { text: LETTERS[pos] }), el('span', { text: q.opts[oi] }), why ? el('span', { class: 'why', text: why }) : null]));
      });
      if (q.any && a === undefined) ul.appendChild(el('li', { class: 'right' }, [el('b', { text: '✓' }), el('span', { text: anyText(q) })]));
      list.appendChild(el('li', { class: 'rq ' + (vd ? 'void' : good ? 'hit' : 'miss') }, [
        el('div', { class: 'qq' }, [el('small', { text: t('p.question_n', { n: i + 1 }) + ' · ' + stText }), q.q]),
        q.img ? qImage(q.img) : null, ul]));
    });
  }
  pShow('p-results');
  // Po uplynutí času na prezeranie sa výsledky zo stránky zmažú (skript ich potom už ani nepošle).
  clearTimeout(P.hide);
  if (typeof R.left === 'number') P.hide = setTimeout(pupilReviewOver, Math.max(1000, R.left));
}
function pupilReviewOver() {
  clearTimeout(P.hide); P.hide = null;
  $('r-list').innerHTML = '';
  pFail(t('p.review_over'));
}

/* ---------- náhľad ako žiak (?preview=1) ---------- */
// Učiteľ otvorí z ponuky písomky stránku žiaka s jej otázkami. Spojenie so skriptom tabuľky nahradí napodobnenina v prehliadači:
// nič sa neukladá, odchod z testu sa nestráži, po odovzdaní sa hneď ukáže vyhodnotenie (ako žiakovi po uzavretí).
// Údaje (balík otázok so správnymi odpoveďami) pripraví aplikácia učiteľa do úložiska prehliadača.
function previewStart() {
  var D = store('preview');
  if (!D || !D.pack || !D.pack.q) { pFail(t('p.preview_none')); return; }
  P.preview = D; P.t = 'preview-' + D.id; P.device = 'preview';
  store(sessKey(), null);
  document.body.classList.add('preview');
  document.body.appendChild(el('div', { class: 'previewbar', text: t('p.preview_bar', { title: D.title }) }));
  document.title = t('p.preview_title', { title: D.title });
  var PV = { state: 'open', start: 0, done: false, ans: {}, who: null };
  var left = function () { return PV.start ? PV.start + D.total * 60000 - Date.now() : D.total * 60000; };
  var keysFor = function (g) { return D.groups ? (g === 'B' ? D.keysB : D.keysA) : D.keys; };
  var who = function (p) { var x = String(p || '').split('|'); return { g: D.groups ? (x[0] === 'B' ? 'B' : 'A') : '', dys: x[1] === 'dys' ? 1 : 0 }; };
  // dys: žiak z hárka Čas dostane otázky s dopisovaním, ktoré majú aj možnosti, s možnosťami (ako publicQs_ v Code.gs)
  var pub = function (keys, dys) {
    var out = {};
    keys.forEach(function (k) {
      var q = D.pack.q[k]; if (!q) return;
      out[k] = q.text && dys && q.mc ? { q: q.q, opts: q.mc, img: q.img || '' } : q.num ? { q: q.q, opts: [], text: 1, num: 1, neg: q.val < 0 ? 1 : 0, img: q.img || '' } : q.text ? { q: q.q, opts: [], text: 1, img: q.img || '' } : { q: q.q, opts: q.opts, img: q.img || '' };
      if (q.last) out[k].last = 1;
      if (q.min && out[k].text) out[k].min = q.min;
    });
    return out;
  };
  var me = function () { return { done: PV.done ? 1 : 0, lock: 0, end: 0, left: left(), ad: 0, leaves: 0 }; };
  var fake = {
    pupilInit: function () {
      var names = (D.groups ? ['A', 'B'] : ['']).reduce(function (a, g) {
        return a.concat([{ id: g || 'all', label: g ? t('p.preview_group', { g: g }) : t('p.preview_pupil') }, { id: (g || 'all') + '|dys', label: g ? t('p.preview_group_dys', { g: g }) : t('p.preview_pupil_dys') }]);
      }, []);
      return { v: APP.version, id: D.id, cls: D.cls, state: PV.state, total: D.total, n: keysFor('A').length, groups: D.groups, penalty: D.penalty, title: D.title, names: names };
    },
    pupilLogin: function (d) {
      var w = who(d.p), keys = keysFor(w.g); PV.who = d.p;
      return { ok: true, pid: d.p, name: t('p.preview_pupil'), group: w.g, total: D.total, penalty: D.penalty, shuffle: D.shuffle, keys: keys, qs: pub(keys, w.dys), begun: !!PV.start, left: left(), dys: w.dys };
    },
    pupilBegin: function () { if (!PV.start) PV.start = Date.now(); return { ok: true, left: left(), ad: 0, total: D.total, leaves: 0, lock: 0, ep: 0 }; },
    pupilSave: function () { return { ok: true, left: left(), ad: 0 }; },
    pupilAway: function () { return { ok: true, lock: 0, left: left(), ad: 0, leaves: 0 }; },
    pupilEvent: function () { return { ok: true }; },
    pupilState: function (d) { return d.p ? { state: PV.state, me: me() } : { state: PV.state }; },
    pupilSubmit: function (d) { PV.ans = d.ans || {}; PV.done = true; PV.state = 'closed'; return { ok: true }; },
    pupilResult: function (d) {
      var w = who(d.p), keys = keysFor(w.g), ans = PV.ans, ok = 0, out = { keys: keys, ans: ans, qs: {}, st: {}, pts: {} };
      var counted = keys.filter(function (k) { return !voidSkip(D.pack.q[k]); }), pts = {};
      counted.forEach(function (k) { pts[k] = ansPts(D.pack.q[k], ans[k]); });
      // náhľad s úpravou pre dyslexiu = žiak z hárka Čas: úľava (Ú) ako v skripte tabuľky
      var drop = w.dys ? relDrop(D.pack, counted, pts) : [];
      counted = counted.filter(function (k) { return drop.indexOf(k) < 0; });
      counted.forEach(function (k) { ok += pts[k]; });
      ok = Math.round(ok * 100) / 100;
      keys.forEach(function (k) {
        var q = D.pack.q[k]; if (!q) return;
        out.pts[k] = ansPts(q, ans[k]); out.st[k] = gradeAns(q, ans[k]);
        out.qs[k] = q.text && q.mc && (typeof ans[k] === 'number' || (ans[k] === undefined && w.dys)) ? { q: q.q, opts: q.mc, img: q.img || '', ok: q.mok }
          : q.num ? { q: q.q, opts: [], text: 1, num: 1, ok: numText(q), img: q.img || '' } : q.text ? { q: q.q, opts: [], text: 1, acc: ansAccepted(q), img: q.img || '' } : { q: q.q, opts: q.opts, img: q.img || '', ok: q.ok };
        if (q.void) out.qs[k].void = q.void;
        if (q.any) { out.qs[k].any = 1; if (q.min) out.qs[k].min = q.min; }
        if (drop.indexOf(k) >= 0) out.qs[k].void = 'rel';
      });
      return Object.assign(out, { name: t('p.preview_pupil'), cls: D.cls, title: D.title, sent: '', group: w.g, ok: ok, n: counted.length, pct: counted.length ? ok / counted.length : 0,
        leaves: 0, penalty: D.penalty, ended: false, reveal: 'all', left: 3600000, dys: w.dys });
    }
  };
  // všetky volania skriptu idú do napodobneniny (s krátkym oneskorením ako pri sieti)
  api = function (action, data) {
    var fn = fake[action];
    return sleep(120).then(function () { if (!fn) throw ApiError('bad_request', action); return JSON.parse(JSON.stringify(fn(data || {}))); });
  };
  apiRetry = function (action, data) { return api(action, data); };
  P.device = 'preview';
  pLoading();
  api('pupilInit', {}).then(function (info) { P.info = info; P.penalty = info.penalty; pupilNames(); });
}

/* ---------- úprava pre dyslexiu: väčšie písmo a predčítanie otázky ---------- */
// Predčítanie cez hlasový výstup prehliadača (Web Speech API): slovenský hlas, ak ho zariadenie má, inak český.
// Otázka a každá možnosť idú ako samostatné vety (Chrome dlhý text niekedy uprostred preruší); práve čítaná časť sa zvýrazní.
var TTS = { ok: 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function', on: false, id: 0 };
function dysApply(on) {
  document.body.classList.toggle('dys', !!on);
  if (on && TTS.ok) try { speechSynthesis.getVoices(); } catch (e) { /* hlasy sa načítajú neskôr */ }
}
function ttsVoice() {
  var v = []; try { v = speechSynthesis.getVoices() || []; } catch (e) { /* bez hlasov */ }
  var of = function (code) { return v.filter(function (x) { return String(x.lang || '').toLowerCase().replace('_', '-').split('-')[0] === code; }); };
  var list = of('sk'); if (!list.length) list = of('cs');
  return list.filter(function (x) { return x.localService; })[0] || list[0] || null;
}
function speakMark(node) {
  [].forEach.call(document.querySelectorAll('.reading'), function (e) { e.classList.remove('reading'); });
  if (node) node.classList.add('reading');
}
function speakBtn() {
  var b = $('g-speak');
  b.classList.toggle('on', TTS.on); b.setAttribute('aria-pressed', TTS.on ? 'true' : 'false');
  b.title = t(TTS.on ? 'p.speak_stop' : 'p.speak'); b.setAttribute('aria-label', b.title);
}
function speakStop() {
  if (!TTS.ok) return;
  TTS.id++;
  if (TTS.on) { TTS.on = false; try { speechSynthesis.cancel(); } catch (e) { /* nevadí */ } }
  speakMark(null); speakBtn();
}
function speakQuestion() {
  if (!TTS.ok || P.phase !== 'test') return;
  if (TTS.on) { speakStop(); return; }
  var S = P.S, k = curKey(), q = P.qs[k], voice = ttsVoice(), id = ++TTS.id;
  // [text, čo zvýrazniť]: otázka, potom možnosti v poradí, v akom ich žiak vidí
  var parts = [[q.q, function () { return $('g-q'); }]];
  if (!q.text) S.opt[k].forEach(function (oi, pos) { parts.push([LETTERS[pos] + ': ' + q.opts[oi], function () { return $('g-opts').children[pos]; }]); });
  try { speechSynthesis.cancel(); } catch (e) { /* nevadí */ }
  TTS.on = true; speakBtn();
  parts.forEach(function (p, i) {
    var u = new SpeechSynthesisUtterance(p[0]);
    u.lang = voice ? voice.lang : 'sk-SK'; if (voice) u.voice = voice;
    u.rate = 0.9;
    u.onstart = function () { if (TTS.id === id && curKey() === k) speakMark(p[1]()); };
    if (i === parts.length - 1) u.onend = u.onerror = function () { if (TTS.id === id) { TTS.on = false; speakMark(null); speakBtn(); } };
    speechSynthesis.speak(u);
  });
}

/* ---------- tlačidlá a klávesnica ---------- */
(function () {
  $('g-prev').onclick = function () { pupilGo(P.S.idx - 1); };
  $('g-btn').onclick = function () { var S = P.S; if (S.idx + 1 < S.order.length) pupilGo(S.idx + 1); else pupilAskSubmit(); };
  $('g-flag').onclick = pupilFlag;
  $('g-speak').onclick = speakQuestion;
  $('g-submit').onclick = pupilAskSubmit;
  zoomable($('g-img'));
  var inp = $('g-input');
  inp.addEventListener('input', pupilType);
  inp.addEventListener('change', pupilType);
  // viacriadkové políčko: Enter robí nový riadok (uloží sa ako medzera)
  $('g-area').addEventListener('input', pupilType);
  $('g-area').addEventListener('change', pupilType);
  // Enter: na ďalšiu otázku (pri poslednej sa klávesnica len skryje)
  inp.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault(); pupilType();
    var S = P.S; if (S.idx + 1 < S.order.length) pupilGo(S.idx + 1); else inp.blur();
  });
  // Na počítači: písmeno vyberie možnosť, šípky prepínajú otázky (nie pri písaní do políčka).
  document.addEventListener('keydown', function (e) {
    if (P.phase !== 'test' || $('p-game').hidden || e.ctrlKey || e.metaKey || e.altKey || zoomOpen()) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var S = P.S, k = curKey(), i = LETTERS.indexOf(String(e.key).toUpperCase());
    if (i >= 0 && i < S.opt[k].length) { pupilAnswer(S.opt[k][i]); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { pupilGo(S.idx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { pupilGo(S.idx - 1); e.preventDefault(); }
  });
})();
pupilStart();
