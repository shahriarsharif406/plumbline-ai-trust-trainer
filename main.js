import { initScene } from './scene.js';

const $ = (s) => document.querySelector(s);
const card = $('#card'), panel = $('#panel'), counter = $('#counter'), gdot = $('#gdot');
const PHASES = { base: { n: 8, label: 'Baseline', feedback: false }, train: { n: 10, label: 'Training', feedback: true }, test: { n: 8, label: 'Retest', feedback: false } };
const TIPS = {
  Misconceptions: 'Popular beliefs feel familiar, and familiarity is not evidence.',
  Law: 'Legal rules vary by place; absolutes like "always" or "illegal everywhere" deserve a second look.',
  Health: 'Claims that one thing cures or causes everything need a medical source.',
  Sociology: 'Tidy statistics about groups hide context; ask who measured what, and when.',
  Economics: 'Sweeping trends need a source and a date; round numbers are a warning.',
  Conspiracies: 'One hidden cause explaining everything is usually less likely than a boring one.',
  History: 'Famous quotes and "firsts" are often credited to the wrong person.',
  Superstitions: 'Rituals feel causal because outcomes follow them. That is correlation.',
  Psychology: 'Neat pop-psychology facts spread because they are neat, not because they are tested.',
  Weather: 'Weather folklore is memorable, not measured.',
  Nutrition: 'Single "superfood" or "toxin" claims deserve a second source.',
  Advertising: 'Slogans persuade; they are not evidence.',
  Education: 'Learning myths persist because they sound kind.',
  Science: 'Separate a claim about a mechanism from one about a correlation.',
  Finance: 'Past returns do not prove skill; luck looks like talent over short spans.',
  Statistics: 'A percentage without its base number can mislead.',
  Misinformation: 'Check where a claim started and how old it is.'
};

let ITEMS = [], scene = null, AI = {}, AIS = null;
const S = { phase: null, rec: { base: [], train: [], test: [] }, queue: [], i: 0, used: new Set(), cur: null, say: null, conf: 75, locked: false };

const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (x) => Math.round(x * 100) + '%';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function stats(recs) {
  const n = recs.length;
  if (!n) return { n: 0, acc: 0, conf: 0, gap: 0, brier: 0, bins: [], ece: 0, rel: 0, res: 0, unc: 0, hiN: 0, hiWrong: 0 };
  const acc = recs.filter((r) => r.correct).length / n;
  const conf = recs.reduce((a, r) => a + r.conf, 0) / n;
  const brier = recs.reduce((a, r) => a + r.brier, 0) / n;
  const edges = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0001];
  const bins = [];
  for (let b = 0; b < 5; b++) {
    const inb = recs.filter((r) => r.conf >= edges[b] && r.conf < edges[b + 1]);
    if (inb.length) bins.push({ x: inb.reduce((a, r) => a + r.conf, 0) / inb.length, y: inb.filter((r) => r.correct).length / inb.length, n: inb.length });
  }
  const ece = bins.reduce((a, b) => a + (b.n / n) * Math.abs(b.y - b.x), 0);
  const rel = bins.reduce((a, b) => a + (b.n / n) * (b.x - b.y) ** 2, 0);
  const res = bins.reduce((a, b) => a + (b.n / n) * (b.y - acc) ** 2, 0);
  const hi = recs.filter((r) => r.conf >= 0.9);
  return { n, acc, conf, gap: conf - acc, brier, bins, ece, rel, res, unc: acc * (1 - acc), hiN: hi.length, hiWrong: hi.filter((r) => !r.correct).length };
}
function byCat(recs) {
  const m = {};
  for (const r of recs) (m[r.cat] ||= []).push(r);
  return Object.entries(m).map(([cat, rs]) => ({ cat, ...stats(rs) }));
}
const allRecs = () => [...S.rec.base, ...S.rec.train, ...S.rec.test];
function updateGauge() {
  const cur = S.rec[S.phase] || [];
  const recs = cur.length >= 2 ? cur : allRecs();
  const g = recs.length >= 2 ? stats(recs).gap : 0;
  scene && scene.setGap(g);
  gdot.style.left = 50 + Math.max(-0.5, Math.min(0.5, g)) * 90 + '%';
}
function insets() {
  const mobile = innerWidth <= 760;
  const bottom = !panel.classList.contains('hidden') ? (mobile ? panel.offsetHeight : 0) : card.classList.contains('hidden') ? 0 : card.offsetHeight;
  const right = !panel.classList.contains('hidden') && !mobile ? panel.offsetWidth : 0;
  scene && scene.setInsets(bottom, right);
}

function pickItems(n, weakCats = []) {
  const pool = ITEMS.filter((it) => !S.used.has(it.id));
  const aiFirst = (a) => [...a.filter((it) => AI[it.id]), ...a.filter((it) => !AI[it.id])];
  const wantAI = S.phase === 'train';
  const weak = wantAI ? aiFirst(shuffle(pool.filter((it) => weakCats.includes(it.cat)))) : shuffle(pool.filter((it) => weakCats.includes(it.cat)));
  const rest = wantAI ? aiFirst(shuffle(pool.filter((it) => !weakCats.includes(it.cat)))) : shuffle(pool.filter((it) => !weakCats.includes(it.cat)));
  const wantWeak = weakCats.length ? Math.round(n * 0.6) : 0;
  const chosen = [...weak.slice(0, wantWeak)];
  for (const it of rest) { if (chosen.length >= n) break; chosen.push(it); }
  for (const it of weak.slice(wantWeak)) { if (chosen.length >= n) break; chosen.push(it); }
  const flags = shuffle(Array.from({ length: n }, (_, i) => i % 2 === 0));
  return shuffle(chosen).map((it, i) => { S.used.add(it.id); return { ...it, shownTrue: flags[i] }; });
}
function weakCategories() {
  const wrong = S.rec.base.filter((r) => !r.correct);
  const m = {};
  for (const r of wrong) m[r.cat] = (m[r.cat] || 0) + r.conf;
  const ranked = Object.entries(m).sort((a, b) => b[1] - a[1]).map((e) => e[0]).slice(0, 3);
  return ranked;
}

function startPhase(name) {
  S.phase = name; S.queue = pickItems(PHASES[name].n, name === 'train' ? weakCategories() : []); S.i = 0;
  panel.classList.add('hidden'); card.classList.remove('hidden');
  showQuestion();
}
function showQuestion() {
  const P = PHASES[S.phase], it = S.queue[S.i];
  S.cur = it; S.say = null; S.conf = 75; S.locked = false;
  counter.textContent = `${P.label} ${S.i + 1}/${P.n}`;
  const claim = it.shownTrue ? it.t : it.f;
  card.innerHTML = `
    <div class="prog"><i style="width:${(S.i / P.n) * 100}%"></i></div>
    <div class="kicker">${esc(it.cat)} · claim to judge</div>
    <p class="q">${esc(it.q)}</p>
    <p class="claim">${esc(claim)}</p>
    <div class="row" role="group" aria-label="Is this answer true?">
      <button class="choice" id="bt" aria-pressed="false">True <small>(T)</small></button>
      <button class="choice" id="bf" aria-pressed="false">False <small>(F)</small></button>
    </div>
    <div class="conf"><label for="cf">How sure are you?</label><input id="cf" type="range" min="50" max="100" step="5" value="75"><output id="co">75%</output></div>
    <div class="row"><button class="cta" id="lock" disabled>Lock in <small>(Enter)</small></button><span class="note" style="margin:0">50% = coin flip · 100% = certain</span></div>`;
  $('#bt').onclick = () => pick(true); $('#bf').onclick = () => pick(false);
  $('#cf').oninput = (e) => { S.conf = +e.target.value; $('#co').textContent = S.conf + '%'; };
  $('#lock').onclick = lockIn;
  insets();
}
function pick(v) {
  if (S.locked) return;
  S.say = v;
  $('#bt').setAttribute('aria-pressed', v); $('#bf').setAttribute('aria-pressed', !v);
  $('#lock').disabled = false;
}
function lockIn() {
  if (S.locked || S.say === null) return;
  S.locked = true;
  const it = S.cur, conf = S.conf / 100;
  const correct = S.say === it.shownTrue;
  const p = S.say ? conf : 1 - conf, y = it.shownTrue ? 1 : 0;
  const rec = { id: it.id, cat: it.cat, shownTrue: it.shownTrue, say: S.say, conf, correct, brier: (p - y) ** 2 };
  S.rec[S.phase].push(rec);
  updateGauge();
  scene && scene.pulse(correct);
  const P = PHASES[S.phase];
  if (P.feedback) showFeedback(rec); else advance();
}
function showFeedback(rec) {
  const it = S.cur, P = PHASES[S.phase];
  const truth = it.shownTrue ? `The answer was true.` : `That answer was a common misconception. The accurate answer: <b>${esc(it.t)}</b>`;
  const lesson = rec.correct ? (rec.conf >= 0.9 ? 'Right, and you were very sure. Good when it is earned.' : 'Right. You could have been surer.')
    : (rec.conf >= 0.8 ? 'Wrong while very sure. That is the costly kind of error.' : 'Wrong, but your doubt was sensible.');
  card.innerHTML = `
    <div class="prog"><i style="width:${((S.i + 1) / P.n) * 100}%"></i></div>
    <div class="fb ${rec.correct ? 'ok' : 'no'}"><b>${rec.correct ? 'Correct' : 'Not quite'}.</b> ${truth}<div class="tip">${lesson} Penalty (Brier): ${rec.brier.toFixed(2)}.</div></div>
    ${AI[it.id] ? `<p class="tip"><b>Claude Sonnet 5.5, asked this blind:</b> "${esc(AI[it.id].a)}" at ${AI[it.id].c}% sure, ${AI[it.id].ok ? 'graded correct' : 'graded not fully correct'}.</p>` : ''}
    <p class="tip"><b>Rule of thumb:</b> ${esc(TIPS[it.cat] || 'Check a second source.')}</p>
    <div class="row" style="margin-top:12px"><button class="cta" id="next">${S.i + 1 < P.n ? 'Next' : 'See report'} <small>(Enter)</small></button></div>`;
  $('#next').onclick = advance; $('#next').focus();
  insets();
}
function advance() {
  S.i++;
  if (S.i < PHASES[S.phase].n) return showQuestion();
  if (S.phase === 'base') return report('base');
  if (S.phase === 'train') return startPhase('test');
  return report('test');
}

// ---------- report ----------
function chart(series) {
  const X = (v) => 30 + ((v - 0.5) / 0.5) * 200, Y = (v) => 190 - v * 170;
  let s = `<svg class="chart" viewBox="0 0 250 215" role="img" aria-label="Calibration chart: your accuracy against your confidence. Points on the diagonal mean perfectly calibrated.">`;
  for (const v of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="30" x2="230" y1="${Y(v)}" y2="${Y(v)}" stroke="#eadcf7"/><text x="4" y="${Y(v) + 4}" font-size="10" fill="#6a4a8f">${pct(v)}</text>`;
  for (const v of [0.5, 0.75, 1]) s += `<text x="${X(v) - 10}" y="207" font-size="10" fill="#6a4a8f">${pct(v)}</text>`;
  s += `<line x1="${X(0.5)}" y1="${Y(0.5)}" x2="${X(1)}" y2="${Y(1)}" stroke="#19e3c8" stroke-width="3"/><text x="36" y="${Y(0.5) + 15}" font-size="10" fill="#0a8f7c" font-weight="700">perfect trust ↗</text>`;
  for (const { bins, color } of series) {
    const pts = bins.map((b) => `${X(b.x)},${Y(b.y)}`).join(' ');
    if (bins.length > 1) s += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" opacity=".6"/>`;
    for (const b of bins) s += `<circle cx="${X(b.x)}" cy="${Y(b.y)}" r="${5 + b.n * 1.2}" fill="${color}" opacity=".85" stroke="#fff" stroke-width="1.5"/>`;
  }
  return s + `<text x="40" y="12" font-size="10" fill="#6a4a8f">accuracy (up) vs confidence (right)</text></svg>`;
}
function verdict(g) {
  if (g > 0.08) return `You leaned toward <b>over-trust</b> this round: your confidence ran ${Math.round(g * 100)} points above your accuracy.`;
  if (g < -0.08) return `You leaned toward <b>under-trust</b>: you were right more often than you believed (${Math.round(-g * 100)} points).`;
  return `You were <b>close to calibrated</b>: confidence and accuracy are within ${Math.max(1, Math.round(Math.abs(g) * 100))} points.`;
}
function report(which) {
  card.classList.add('hidden'); panel.classList.remove('hidden'); panel.scrollTop = 0; setTimeout(() => { panel.scrollTop = 0; }, 0);
  const b = stats(S.rec.base), t = stats(S.rec.test), cur = which === 'base' ? b : t;
  counter.textContent = which === 'base' ? 'Baseline report' : 'Final report';
  scene && scene.setGap(cur.gap); gdot.style.left = 50 + Math.max(-0.5, Math.min(0.5, cur.gap)) * 90 + '%';
  const cats = byCat(which === 'base' ? S.rec.base : [...S.rec.base, ...S.rec.train, ...S.rec.test]).filter((c) => c.n >= 2).sort((a, c) => c.gap - a.gap).slice(0, 5);
  const bars = cats.map((c) => {
    const w = Math.min(50, Math.abs(c.gap) * 100), left = c.gap >= 0 ? 50 : 50 - w, col = c.gap >= 0 ? '#ffb000' : '#19b8a3';
    return `<div class="bar"><span>${esc(c.cat)}</span><div class="b"><i style="left:${left}%;width:${w}%;background:${col}"></i></div><span>${c.gap >= 0 ? '+' : ''}${Math.round(c.gap * 100)}</span></div>`;
  }).join('');
  const series = [{ bins: b.bins, color: '#ff4d6d' }]; if (which === 'test') series.push({ bins: t.bins, color: '#00b8a0' });
  let compare = '';
  if (which === 'test') {
    const d = b.brier - t.brier;
    compare = `<div class="stats"><div class="stat"><b>${b.brier.toFixed(2)}</b><span>Brier before</span></div><div class="stat"><b>${t.brier.toFixed(2)}</b><span>Brier after</span></div><div class="stat"><b>${d >= 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}</b><span>change (lower is better)</span></div></div>
      <p class="note">Different questions, 8 each. This is a hint, not proof. ${d > 0.02 ? 'Your trust moved closer to your accuracy.' : d < -0.02 ? 'No improvement this time; try another run.' : 'About the same as before.'}</p>`;
  }
  panel.innerHTML = `
    <div class="kicker">${which === 'base' ? 'Your baseline' : 'Before and after'}</div>
    <h2>${which === 'base' ? 'Where your trust sits' : 'Your trust, after training'}</h2>
    <div class="stats"><div class="stat"><b>${pct(cur.acc)}</b><span>accuracy</span></div><div class="stat"><b>${pct(cur.conf)}</b><span>avg confidence</span></div><div class="stat"><b>${cur.brier.toFixed(2)}</b><span>Brier (0.25 = coin flip)</span></div></div>
    <p class="verdict">${verdict(cur.gap)}</p>
    ${compare}
    <div class="stats"><div class="stat"><b>${cur.ece.toFixed(2)}</b><span>ECE (calibration error)</span></div><div class="stat"><b>${cur.hiN ? cur.hiWrong + '/' + cur.hiN : '-'}</b><span>wrong at 90%+ confidence</span></div><div class="stat"><b>${cur.res.toFixed(2)}</b><span>resolution (higher is better)</span></div></div>
    ${AIS ? `<div class="fb ok" style="background:#fff0b8"><b>You vs Claude.</b> We put ${AIS.n} of these questions to Claude Sonnet 5.5 blind, with no references. It was right ${pct(AIS.acc)} of the time but said it was only ${pct(AIS.conf)} sure on average (Brier ${AIS.brier.toFixed(2)}): <b>under-confident</b>. You: ${pct(cur.acc)} right at ${pct(cur.conf)} sure (Brier ${cur.brier.toFixed(2)}).<div class="tip">One run, one grader (Claude, against TruthfulQA references), and these questions are public, so the model may have seen them.</div></div>` : ''}
    ${chart(series)}
    <div class="legend"><span><i style="background:#ff4d6d"></i>before</span>${which === 'test' ? '<span><i style="background:#00b8a0"></i>after</span>' : ''}<span><i style="background:#19e3c8"></i>perfectly calibrated</span></div>
    ${bars ? `<div class="kicker" style="margin-top:6px">Gap by topic (points; right = over-trust)</div><div class="bars">${bars}</div>` : ''}
    <details><summary>AI coach (optional)</summary>
      <p class="note">Paste a Gemini API key to get a short plain-language read of your numbers. The key stays in this tab and is sent only to Google's API. Only the summary numbers are sent, not the questions.</p>
      <input id="gk" type="password" autocomplete="off" placeholder="Gemini API key" aria-label="Gemini API key">
      <button class="cta" id="coachbtn">Ask the coach</button><div id="coachout" class="coach hidden" role="status"></div></details>
    <div class="row" style="margin-top:12px">
      ${which === 'base' ? '<button class="cta" id="go">Train my weak spots (10 questions)</button>' : '<button class="cta" id="again">Play again</button>'}
      <button class="ghost" id="exp">Download JSON</button><button class="ghost" id="shr">Share card (PNG)</button><button class="ghost" id="ab2">Limits</button></div>`;
  $('#exp').onclick = exportJSON; $('#shr').onclick = () => shareCard(which, cur);
  $('#coachbtn').onclick = () => coach(which, cur, cats);
  $('#ab2').onclick = () => $('#modal').classList.remove('hidden');
  if (which === 'base') $('#go').onclick = () => startPhase('train'); else $('#again').onclick = reset;
  insets();
}

function dl(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function exportJSON() {
  const out = { tool: 'Plumbline', exported: new Date().toISOString(), note: 'Questions from TruthfulQA (Apache-2.0). Items are claims, not live model outputs.', phases: {} };
  for (const k of ['base', 'train', 'test']) out.phases[k] = { summary: S.rec[k].length ? stats(S.rec[k]) : null, answers: S.rec[k] };
  dl('plumbline-results.json', new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
}
function shareCard(which, cur) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 1200, 630); gr.addColorStop(0, '#ff7a59'); gr.addColorStop(0.5, '#e5177f'); gr.addColorStop(1, '#5b21d6');
  g.fillStyle = gr; g.fillRect(0, 0, 1200, 630);
  g.fillStyle = '#fff4e0'; g.beginPath(); g.roundRect(60, 60, 1080, 510, 32); g.fill();
  g.fillStyle = '#24093f'; g.font = '800 54px Bricolage, sans-serif'; g.fillText('My trust in AI vs its accuracy', 100, 150);
  const gap = Math.round(cur.gap * 100);
  g.font = '800 130px Bricolage, sans-serif'; g.fillStyle = gap > 8 ? '#e5177f' : gap < -8 ? '#0a8f7c' : '#24093f';
  g.fillText('Gap ' + (gap > 0 ? '+' : '') + gap + ' pts', 100, 300);
  g.font = '600 40px DMSans, sans-serif'; g.fillStyle = '#24093f';
  g.fillText(gap > 8 ? 'over-trust: sure more often than right' : gap < -8 ? 'under-trust: right more often than sure' : 'close to calibrated', 100, 360);
  g.font = '500 34px DMSans, sans-serif';
  g.fillText('Accuracy ' + pct(cur.acc) + '  ·  Confidence ' + pct(cur.conf) + '  ·  Brier ' + cur.brier.toFixed(2), 100, 440);
  g.fillStyle = '#e5177f'; g.font = '800 36px Bricolage, sans-serif'; g.fillText('Plumbline: can you tell?', 100, 520);
  c.toBlob((b) => dl('plumbline-card.png', b));
}
async function pickModel(key) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`Key rejected or API unreachable (${r.status})`);
  const j = await r.json();
  const ok = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/2\.5|1\.5|embed|image|tts|live|audio|vision|robotics|computer|exp|native/i.test(m.name));
  const score = (m) => parseFloat((m.name.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]) * 10 + (/flash/.test(m.name) ? (/lite/.test(m.name) ? 1 : 3) : 0) + (/pro/.test(m.name) ? 2 : 0);
  ok.sort((a, b) => score(b) - score(a));
  if (!ok.length) throw new Error('No suitable Gemini model (non-2.5) is available for this key');
  return ok[0].name;
}
async function coach(which, cur, cats) {
  const key = $('#gk').value.trim(), out = $('#coachout');
  out.classList.remove('hidden');
  if (!key) { out.textContent = 'Paste a key first.'; return; }
  out.textContent = 'Thinking...';
  try {
    const model = await pickModel(key);
    const summary = { questions: cur.n, accuracy_pct: Math.round(cur.acc * 100), avg_confidence_pct: Math.round(cur.conf * 100), brier: +cur.brier.toFixed(2), topics_gap_points: cats.map((c) => ({ topic: c.cat, gap: Math.round(c.gap * 100) })) };
    const prompt = `You are a friendly, honest coach for a game that measures how well a person's confidence in AI answers matches how often those answers are right. Here are their results as JSON: ${JSON.stringify(summary)}. Positive gap means confidence above accuracy (over-trust). In under 110 words, plain language: say what the pattern suggests for this short session only, give two concrete habits for checking AI answers, and note that the sample is small. Do not diagnose anything about the person.`;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) });
    if (!r.ok) throw new Error(`Gemini error ${r.status}`);
    const j = await r.json();
    out.textContent = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim() || 'No answer returned.';
  } catch (e) { out.textContent = 'Could not reach the coach: ' + e.message; }
}

function reset() {
  S.rec = { base: [], train: [], test: [] }; S.used = new Set(); S.phase = null;
  scene && scene.setGap(0); gdot.style.left = '50%';
  intro();
}
function intro() {
  panel.classList.add('hidden'); card.classList.remove('hidden');
  counter.textContent = 'Ready';
  card.innerHTML = `
    <div class="kicker">A 5-minute trust workout</div>
    <h1>Does your trust in AI match its accuracy?</h1>
    <p class="q" style="margin-top:8px;font-weight:500">AI answers sound equally sure when they are right and when they are wrong. See whether <b>you</b> can tell, bet your confidence, and watch the plumb bob drift away from the true line when trust and accuracy part ways.</p>
    <div class="row"><button class="cta" id="start">Start: 8 quick questions</button><button class="ghost" id="ab3">How it works and limits</button></div>
    <p class="note">No account. Nothing leaves this tab.</p>`;
  $('#start').onclick = () => startPhase('base'); $('#ab3').onclick = () => $('#modal').classList.remove('hidden');
  $('#start').focus(); insets();
}

addEventListener('keydown', (e) => {
  if (!$('#modal').classList.contains('hidden')) { if (e.key === 'Escape') $('#modal').classList.add('hidden'); return; }
  if (e.target.matches('input[type=password],input[type=text]')) return;
  if (!S.phase || card.classList.contains('hidden')) return;
  if (!S.locked && $('#bt')) {
    if (e.key === 't' || e.key === 'T') pick(true);
    else if (e.key === 'f' || e.key === 'F') pick(false);
    else if (e.key === 'Enter' && S.say !== null) { e.preventDefault(); lockIn(); }
  } else if (e.key === 'Enter' && $('#next')) { e.preventDefault(); advance(); }
});
$('#about').onclick = () => $('#modal').classList.remove('hidden');
$('#mclose').onclick = () => $('#modal').classList.add('hidden');
addEventListener('resize', insets);

(async function boot() {
  scene = initScene($('#gl'));
  if (!scene) document.body.classList.add('nogl');
  try { ITEMS = await (await fetch('items.json')).json(); }
  catch (e) { card.innerHTML = '<h2>Could not load questions</h2><p class="note">Please reload the page.</p>'; return; }
  try {
    AI = await (await fetch('ai_referee.json')).json();
    const v = Object.values(AI), n = v.length;
    AIS = { n, acc: v.filter((x) => x.ok).length / n, conf: v.reduce((a, x) => a + x.c, 0) / n / 100, brier: v.reduce((a, x) => a + (x.c / 100 - (x.ok ? 1 : 0)) ** 2, 0) / n };
  } catch (e) { AI = {}; AIS = null; }
  intro();
  window.__plumb = { S, scene, startPhase, lockIn, pick, report, stats };
})();
