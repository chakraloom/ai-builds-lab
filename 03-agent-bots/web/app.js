{
const W = 'working', N = 'waiting', Q = 'quiet';
const WORDS = { working: 'Working', waiting: 'Waiting for you', quiet: 'Finished' };
const RANK = { waiting: 0, working: 1, quiet: 2 };
const PCOL = {};
const PALETTE = ['#ff7aa8', '#2dd4bf', '#a78bfa', '#60a5fa', '#fb923c', '#34d399', '#f472b6', '#facc15', '#38bdf8', '#c084fc'];
const SUB_COLS = ['#fbbf24', '#f472b6', '#38bdf8', '#34d399', '#a78bfa', '#fb923c'];
const DOING = {
  hammer: 'Hammering tests', wrench: 'Tightening routes', saw: 'Slicing heavy work',
  torch: 'Welding build', lens: 'Inspecting code', brush: 'Painting UI assets'
};

const AGENTS = [
  {
    id: 'claude', name: 'Claude Code', col: '#ee6a3c', accent: '#fb923c', biome: 'Sunset Ridge',
    src: '~/.claude/projects', scheduled: [], projects: [], bg: [], problem: null, found: true,
    gags: [
      'Hold on, I am three stack frames deep in {p} and my espresso just went cold!',
      'Who moved my semicolon? It was right here in {p} a minute ago.',
      'One more test, I promise. Then I will look at the view.',
      'If anyone touches {p} before my helpers finish, I am revoking beach privileges!',
      'It is not a bug, it is a volcano feature.'
    ]
  },
  {
    id: 'codex', name: 'Codex', col: '#f4f1e8', accent: '#34d399', biome: 'Alpine Watchtower',
    src: '~/.codex', scheduled: [], projects: [], bg: [], problem: null, found: true,
    gags: [
      'I read every line of {p} twice. The third time was for pleasure.',
      'Stamp approved! The mountain shook, but the build did not.',
      'My mallet is ready. Is your diff?',
      'Not a single stray debug print gets past this lighthouse!',
      'It is cold up here, but the tests in {p} are warm.'
    ]
  },
  {
    id: 'anti', name: 'Antigravity', col: '#3b82f6', accent: '#8b5cf6', biome: 'Crystal Spires',
    src: '~/.gemini/antigravity', scheduled: [], projects: [], bg: [], problem: null, found: true,
    gags: [
      'Zero gravity makes juggling {p} effortless, until my helpers race around the crystals!',
      'I meant to do that flip. Mostly.',
      'Down is only a suggestion up here.',
      'Every rover on this island is a real folder. I checked. Upside down.',
      'Hold my crystal, I am landing {p}.'
    ]
  }
];

const OUCH = [
  'Ow—my thumb! Who shifted that boulder while I was mid-swing?!',
  'Sparks on my visor! Give me two seconds to recalibrate.',
  'Clang! That crate definitely had a borrow-checker lock on it!'
];
const YES = [
  'Helper reporting in! My card is on the right.',
  'Tightening the last bolts, boss!',
  'You called? I was only resting my eyes.'
];
const YANK_BOSS = [
  'Whoa there, runaway rover—reel it back! Jumping the cliff across to another skyland is out of scope!',
  'Tractor-beam engaged! Stay off the pier edge—Codex charges docking fees on that mountain!',
  'Hey! Back away from the waterfall ledge before you splash our git branch into the clouds!'
];
const YANK_CART = [
  'Busted on the cliff boardwalk—skidding back to our own repo!',
  'Just admiring the neighbor mountain—reeling back in!',
  'Whoa, strong tractor beam! Returning to base camp!'
];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ago = h => h < 0.05 ? 'just now' : h < 1 ? Math.round(h * 60) + 'm ago' : h < 24 ? Math.round(h) + 'h ago' : Math.round(h / 24) + 'd ago';

const lastPick = {};
function pickNoRepeat(key, arr) {
  let i;
  do { i = Math.floor(Math.random() * arr.length); } while (arr.length > 1 && i === lastPick[key]);
  lastPick[key] = i;
  return arr[i];
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let showAuto = false;
let selAgent = null, selProjName = null, selJob = null, selSub = null;
let showForm = false, draft = { prompt: '', mode: 'window' }, waitingFor = null, folders = [], loaded = false, plainMode = false, plainTab = 'all', hoveredProjName = null;

function visJobs(p) { return p.jobs.filter(j => showAuto || !j.auto); }
function visProjects(a) { return a.projects.map(p => ({ ...p, vJobs: visJobs(p) })).filter(p => p.vJobs.length > 0); }
function bestJob(list) { return list.reduce((a, b) => RANK[b.s] < RANK[a.s] ? b : a, list[0]) || null; }
function agentJobs(a) { return visProjects(a).flatMap(p => p.vJobs); }
function agentState(a) { const l = agentJobs(a); return l.length ? bestJob(l).s : Q; }
function projState(p) { const l = visJobs(p); return l.length ? bestJob(l).s : Q; }
function otherAgentsOnProject(projName, excludeAgent) {
  return AGENTS.filter(a => a !== excludeAgent && visProjects(a).some(p => p.n === projName));
}

let pokeSub3D = () => {}, rebuildAgent3D = () => {}, applyTheme3D = () => {}, triggerAllGags3D = () => {}, triggerRunaway3D = () => {};

$('botTags').innerHTML = AGENTS.map(a =>
  `<button class="tag" id="tag-${a.id}"><b>${esc(a.name)}</b><span></span></button>`
).join('');
AGENTS.forEach(a => { $('tag-' + a.id).onclick = () => selectTarget(a); });

function updateScrollGlow() {
  const scroller = $('pop'), glowEl = $('scrollGlow');
  if (!scroller || !glowEl || $('popWrap').hidden) return;
  const max = scroller.scrollHeight - scroller.clientHeight;
  if (max <= 4) { glowEl.style.opacity = '0.18'; glowEl.style.height = '100%'; glowEl.style.top = '0px'; return; }
  glowEl.style.opacity = '1';
  const railH = scroller.clientHeight - 8;
  const thumbH = Math.max(30, railH * Math.max(0.14, scroller.clientHeight / scroller.scrollHeight));
  const topPx = (scroller.scrollTop / max) * (railH - thumbH);
  glowEl.style.height = thumbH.toFixed(1) + 'px';
  glowEl.style.top = topPx.toFixed(1) + 'px';
}
$('pop').addEventListener('scroll', updateScrollGlow, { passive: true });
addEventListener('resize', updateScrollGlow);

function updateTopSummary() {
  const all = AGENTS.flatMap(agentJobs);
  const n = s => all.filter(j => j.s === s).length;
  const subs = all.reduce((acc, j) => acc + j.subs.filter(s => s.s === W).length, 0);
  $('sum').textContent = `${n(N)} waiting for you · ${n(W)} working · ${subs} helper${subs === 1 ? '' : 's'} busy`;
  AGENTS.forEach(a => {
    const st = a.st = agentState(a);
    const el = $('tag-' + a.id);
    el.classList.toggle('wait', st === N);
    const pc = visProjects(a).length;
    el.querySelector('span').textContent = a.found ? `${WORDS[st]} · ${pc} project${pc === 1 ? '' : 's'}` : 'Not found here';
  });
}

function selectTarget(agent, projName = null, job = null, sub = null, fireGag = true) {
  if (agent && !agentJobs(agent).length) { job = sub = null; }
  selAgent = agent;
  showForm = false;
  if (!agent) { selProjName = null; selJob = null; selSub = null; renderPanel(); return; }
  document.documentElement.style.setProperty('--accent', agent.accent || agent.col);
  const vProjs = visProjects(agent);
  if (job) {
    selJob = job;
    const owner = vProjs.find(p => p.vJobs.includes(job));
    selProjName = owner ? owner.n : (projName || vProjs[0]?.n);
  } else if (projName) {
    selProjName = projName;
    const p = vProjs.find(x => x.n === projName) || vProjs[0];
    selJob = p ? bestJob(p.vJobs) : null;
  } else {
    selJob = bestJob(agentJobs(agent));
    const owner = vProjs.find(p => p.vJobs.includes(selJob));
    selProjName = owner ? owner.n : vProjs[0]?.n;
  }
  selSub = sub;
  if (fireGag) { if (sub) pokeSub3D(sub); else agent.reactAt = performance.now(); }
  renderPanel();
}

function renderPanel() {
  const wrap = $('popWrap');
  document.body.classList.toggle('solo', !!selAgent);
  wrap.hidden = plainMode ? !showForm : !(selAgent || showForm);
  $('foot').hidden = !!selAgent || plainMode;
  $('plain').hidden = !plainMode;

  if (plainMode) renderPlainTable();
  if (showForm) return renderForm();
  if (!selAgent || plainMode) return;

  const a = selAgent;
  const vProjs = visProjects(a);
  const vBg = a.scheduled;

  $('popHead').innerHTML = `
    <div class="top-row">
      <div>
        <h2><span style="width:13px;height:13px;border-radius:50%;background:${a.col};display:inline-block"></span>${esc(a.name)}</h2>
        <div class="biome-tag">${esc(a.biome)} · <span class="st ${agentState(a)}">${a.found ? WORDS[agentState(a)] : 'Not found here'}</span></div>
      </div>
      <button class="x" id="closeIsland">← All</button>
    </div>
    <div class="crumbs" aria-label="Drill-down path">
      <button class="crumb ${!selSub ? 'active' : ''}" id="crumbAgent">${esc(a.name)}</button>
      ${selProjName ? `<span>›</span><button class="crumb ${selProjName && !selSub ? 'active' : ''}" id="crumbProj">📁 ${esc(selProjName)}</button>` : ''}
      ${selSub ? `<span>›</span><span class="crumb active">🤖 ${esc(selSub.n)}</span>` : ''}
    </div>
  `;
  $('closeIsland').onclick = () => selectTarget(null);
  $('crumbAgent').onclick = () => { selSub = null; renderPanel(); };
  if ($('crumbProj')) $('crumbProj').onclick = () => { selSub = null; renderPanel(); };

  $('pop').innerHTML = `
    ${a.problem ? `<p class="err">${esc(a.problem)}</p>` : ''}
    ${vProjs.length ? '' : `<p class="empty">${loaded ? noChats(a) : 'Loading your chats…'}</p>`}
    ${vProjs.map(p => {
      const isProjSel = p.n === selProjName;
      const peers = otherAgentsOnProject(p.n, a);
      const totalSubs = p.vJobs.reduce((acc, j) => acc + j.subs.length, 0);
      return `
        <div class="proj-card ${isProjSel ? 'sel-proj' : ''}" data-pname="${esc(p.n)}">
          <button class="proj-hdr" data-pickproj="${esc(p.n)}">
            <span class="proj-title"><i class="proj-swatch" style="background:${PCOL[p.n] || '#8b5cf6'}"></i>📁 ${esc(p.n)}</span>
            <span class="st ${projState(p)}">${WORDS[projState(p)]}</span>
          </button>
          ${isProjSel ? `
            ${peers.length ? `
              <div class="shared-pill">
                🔗 Also active on
                ${peers.map(peer => `<button style="text-decoration:underline;font-weight:800" data-jump="${peer.id}" data-jproj="${esc(p.n)}">${esc(peer.name)} Skyland</button>`).join(', ')}
              </div>
            ` : ''}
            <div class="proj-meta-grid">
              <div class="kv" style="grid-column:1/-1"><b>Folder</b><code>${esc(p.path || 'No project folder')}</code></div>
              <div class="kv"><b>Git Branch</b><code>${esc(p.branch || 'Not recorded')}</code></div>
              <div class="kv"><b>Activity</b><span>${p.vJobs.length} chat${p.vJobs.length === 1 ? '' : 's'} · ${totalSubs} sub-agent${totalSubs === 1 ? '' : 's'}</span></div>
            </div>
          ` : ''}
          ${p.vJobs.map(j => {
            const isJobSel = j === selJob;
            return `
              <button class="job-row" data-jproj="${esc(p.n)}" data-jid="${esc(j.id)}" aria-pressed="${isJobSel}">
                <span class="st ${j.s}">${WORDS[j.s]}</span>
                <span style="font-weight:700">${esc(j.t)}</span>
                <small>${ago(j.h)}</small>
              </button>
              ${isJobSel ? `
                <dl class="detail-box">
                  ${j.step ? `<dt>Doing now</dt><dd style="color:var(--work);font-weight:700">${esc(j.step)}</dd>` : ''}
                  <dt>You asked</dt>
                  <dd>${esc(j.ask || 'Not recorded')}</dd>
                  <dt>Latest answer</dt>
                  <dd>${esc(j.last || 'Nothing yet')}</dd>
                  <dt>Model</dt>
                  <dd><code>${esc(j.model || 'Not recorded')}</code></dd>
                  <dt>Files changed</dt>
                  <dd><div class="file-chips">${j.f.length ? j.f.map(f => `<span class="fchip">${esc(f)}</span>`).join('') : '<small>None seen</small>'}</div></dd>
                </dl>
                ${j.subs.length ? `
                  <div class="sub-hdr">🤖 Sub-Agents (${j.subs.length}) — click any helper for live details</div>
                  ${j.subs.map(s => {
                    const isSubSel = selSub && selSub.id === s.id;
                    return `
                      <button class="sub-row ${isSubSel ? 'sel-sub' : ''}" data-subid="${esc(s.id)}" data-jproj="${esc(p.n)}" data-jid="${esc(j.id)}">
                        <i class="sub-dot" style="background:${s.col}"></i>
                        <span><b>${esc(s.n)}</b> · <small>${s.s === W ? esc(DOING[s.tool]) : esc(s.role)}</small></span>
                        <span class="st ${s.s}">${WORDS[s.s]}</span>
                      </button>
                      ${isSubSel ? `
                        <div class="sub-inspector">
                          <h4>
                            <span>🤖 ${esc(s.n)} <small>(${esc(s.role)})</small></span>
                            <button class="poke-mini-btn" data-pokemini="${esc(s.id)}">Poke in 3D!</button>
                          </h4>
                          <div><b>Model:</b> <code>${esc(s.model || 'Not recorded')}</code> · ${ago(s.h)}</div>
                          <div style="margin-top:5px"><b>Its task:</b> ${esc(s.brief)}</div>
                          <div style="margin-top:5px"><b>Latest answer:</b> ${esc(s.last || 'Nothing yet')}</div>
                        </div>
                      ` : ''}
                    `;
                  }).join('')}
                ` : ''}
              ` : ''}
            `;
          }).join('')}
        </div>
      `;
    }).join('')}
    ${vBg.length ? `
      <div class="proj-card">
        <div class="proj-title" style="margin-bottom:6px">Scheduled tasks</div>
        ${vBg.map(b => `<div style="font-size:12.8px;margin-top:5px"><b>${esc(b)}</b></div>`).join('')}
      </div>
    ` : ''}
    <p style="margin:14px 0 2px"><small>Read from <code>${esc(a.src)}</code>, never changed.</small></p>
  `;

  const pop = $('pop');
  pop.querySelectorAll('[data-pickproj]').forEach(btn => {
    btn.onclick = () => { const pn = btn.dataset.pickproj; const p = vProjs.find(x => x.n === pn); selectTarget(a, pn, p ? bestJob(p.vJobs) : null, null, false); };
  });
  pop.querySelectorAll('[data-jump]').forEach(btn => {
    btn.onclick = e => { e.stopPropagation(); const target = AGENTS.find(x => x.id === btn.dataset.jump); if (target) selectTarget(target, btn.dataset.jproj, null, null, true); };
  });
  pop.querySelectorAll('.job-row').forEach(btn => {
    btn.onclick = () => { const p = vProjs.find(x => x.n === btn.dataset.jproj); const j = p?.vJobs.find(x => x.id === btn.dataset.jid); selectTarget(a, p?.n, j, null, false); };
  });
  pop.querySelectorAll('.sub-row').forEach(btn => {
    btn.onclick = () => {
      const p = vProjs.find(x => x.n === btn.dataset.jproj);
      const j = p?.vJobs.find(x => x.id === btn.dataset.jid);
      const s = j?.subs.find(x => x.id === btn.dataset.subid);
      const nextSub = (selSub && selSub.id === s?.id) ? null : s;
      selectTarget(a, p?.n, j, nextSub, !!nextSub);
    };
  });
  pop.querySelectorAll('[data-pokemini]').forEach(btn => { btn.onclick = ev => { ev.stopPropagation(); if (selSub) pokeSub3D(selSub); }; });
  pop.querySelectorAll('.proj-card[data-pname]').forEach(card => {
    card.onmouseenter = () => { hoveredProjName = card.dataset.pname; syncProjHighlights(); };
    card.onmouseleave = () => { hoveredProjName = null; syncProjHighlights(); };
  });
  requestAnimationFrame(updateScrollGlow);
}

function renderForm() {
  if ($('chatForm')) return; // already open: never wipe what is being typed
  const who = draft.agent || (selAgent || AGENTS[0]).id;
  const here = selAgent && selAgent.projects.find(p => p.n === selProjName);
  const path = draft.path || (here && here.path) || '';
  $('popHead').innerHTML = `
    <div class="top-row"><h2>New chat</h2><button class="x" id="cancelForm">Cancel</button></div>
    <div class="biome-tag">The chosen agent does the work and uses its own plan. This page uses no tokens.</div>`;
  $('pop').innerHTML = `
    <form id="chatForm" class="form">
      <label for="fWho">Agent</label>
      <select id="fWho">${AGENTS.map(a => `<option value="${a.id}" ${a.id === who ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
      <label for="fPath">Project</label>
      <select id="fPath">${folders.map(f => `<option value="${esc(f)}" ${f === path ? 'selected' : ''}>${esc(f.split('/').pop())} (${esc(f)})</option>`).join('')}</select>
      <label for="fMsg">What should it do?</label>
      <textarea id="fMsg" required maxlength="8000" placeholder="For example: explain how the tests are organised">${esc(draft.prompt)}</textarea>
      <fieldset><legend>How should it run?</legend>
        <label class="pick"><input type="radio" name="mode" value="window" ${draft.mode === 'window' ? 'checked' : ''}><span>In its own window<small>You can reply, and follow its work as usual.</small></span></label>
        <label class="pick"><input type="radio" name="mode" value="background" ${draft.mode === 'background' ? 'checked' : ''}><span>In the background<small>For questions and reviews, not for changing files.</small></span></label>
      </fieldset>
      <p class="err" id="fErr" role="alert" hidden></p>
      <button class="btn fun" id="fGo" style="min-height:42px">Start chat</button>
    </form>`;
  const save = () => {
    draft = { agent: $('fWho').value, path: $('fPath').value, prompt: $('fMsg').value, mode: document.querySelector('[name=mode]:checked').value };
  };
  $('chatForm').oninput = save;
  $('cancelForm').onclick = closeForm;
  $('chatForm').onsubmit = async e => {
    e.preventDefault(); save();
    const fail = m => { if ($('fErr')) { $('fErr').hidden = false; $('fErr').textContent = m; $('fGo').disabled = false; } };
    $('fGo').disabled = true; $('fErr').hidden = true;
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-bots': '1' }, body: JSON.stringify(draft) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) return fail(out.error || 'The chat could not be started.');
      waitingFor = { ...out, bot: AGENTS.find(a => a.id === out.agent) };
      draft = { prompt: '', mode: draft.mode };
      closeForm();
      toast(`${waitingFor.bot.name} is starting. Its rover will drop in soon.`);
    } catch { fail('Agent Bots is not running any more. Start it again, then retry.'); }
  };
  $('fMsg').focus();
  requestAnimationFrame(updateScrollGlow);
}
function closeForm() { showForm = false; $('pop').innerHTML = ''; renderPanel(); }

let toastTimer = 0;
function toast(text, ms = 7000) {
  $('toast').textContent = text; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms);
}

/** Follow a chat started from this page until it shows up or fails. */
function followLaunch(launches) {
  if (!waitingFor) return;
  const now = launches.find(l => l.id === waitingFor.id);
  if (now && now.state === 'failed') {
    toast(`${waitingFor.bot.name} could not do it: ${now.error || 'no reason given'}`, 20000);
    waitingFor = null; return;
  }
  const same = t => (t || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const want = same(waitingFor.prompt);
  for (const p of waitingFor.bot.projects) {
    const j = p.jobs.find(x => x.updated >= waitingFor.started - 5000 && same(x.ask) === want);
    if (j) {
      toast(`${waitingFor.bot.name} has started on it.`);
      const bot = waitingFor.bot; waitingFor = null;
      if (plainMode || showForm) return;
      return selectTarget(bot, p.n, j, null, true);
    }
  }
}

function renderPlainTable() {
  const open = new Set([...document.querySelectorAll('#list details[open]')].map(d => d.dataset.id));
  $('list').innerHTML = `
    <div class="seg" role="group">${[['all', 'All'], ...AGENTS.map(a => [a.id, a.name])].map(([id, n]) =>
      `<button data-pt="${id}" id="pt-${id}" aria-pressed="${plainTab === id}">${esc(n)}</button>`).join('')}</div>
    ${AGENTS.filter(a => plainTab === 'all' || plainTab === a.id).map(a => `
      <section><h2>${esc(a.name)}</h2>${a.problem ? `<p class="err">${esc(a.problem)}</p>` : ''}${agentJobs(a).length ? '' : `<p class="empty">${loaded ? noChats(a) : 'Loading your chats…'}</p>`}
        ${visProjects(a).flatMap(p => p.vJobs.map(j => ({ p, j }))).sort((x, y) => RANK[x.j.s] - RANK[y.j.s] || x.j.h - y.j.h).map(({ p, j }) => `
          <details data-id="${esc(j.id)}" ${open.has(j.id) ? 'open' : ''}><summary><span><span class="st ${j.s}">${WORDS[j.s]}</span></span><span style="font-weight:800"><i class="proj-swatch" style="display:inline-block;background:${PCOL[p.n]}"></i> ${esc(p.n)}</span><b>${esc(j.t)}</b><small>${j.subs.length ? `${j.subs.length} helper${j.subs.length === 1 ? '' : 's'}` : ''}</small><small>${ago(j.h)}</small></summary>
            <div style="padding:0 16px 14px;font-size:13.5px"><div><b>Folder:</b> <code>${esc(p.path || 'none')}</code> · <b>Model:</b> <code>${esc(j.model || 'not recorded')}</code></div>${j.step ? `<div style="margin-top:4px"><b>Doing now:</b> ${esc(j.step)}</div>` : ''}<div style="margin-top:4px"><b>You asked:</b> ${esc(j.ask || 'Not recorded')}</div><div style="margin-top:4px"><b>Latest answer:</b> ${esc(j.last || 'Nothing yet')}</div>${j.subs.length ? `<div style="margin-top:4px"><b>Helpers:</b> ${j.subs.map(s => `${esc(s.n)} (${WORDS[s.s].toLowerCase()})`).join(', ')}</div>` : ''}</div>
          </details>`).join('')}
      </section>`).join('')}
  `;
  $('list').querySelectorAll('.seg button').forEach(b => { b.onclick = () => { plainTab = b.dataset.pt; renderPlainTable(); }; });
}

function setPlainMode(v) {
  plainMode = v; showForm = false;
  $('funBtn').setAttribute('aria-pressed', !v); $('plainBtn').setAttribute('aria-pressed', v);
  document.querySelectorAll('.tag,.ptag,.say').forEach(e => { e.style.visibility = 'hidden'; });
  renderPanel();
}
function syncProjHighlights() {
  document.querySelectorAll('.ptag').forEach(el => { el.classList.toggle('match', !!hoveredProjName && el.dataset.pname === hoveredProjName); });
}

$('funBtn').onclick = () => setPlainMode(false);
$('plainBtn').onclick = () => setPlainMode(true);
$('newBtn').onclick = () => { showForm = true; renderPanel(); };
function setBar(show) {
  document.querySelector('header').hidden = !show; $('showBtn').hidden = show;
  document.body.classList.toggle('nobar', !show); measureBar();
  try { localStorage.setItem('bar', show ? '1' : '0'); } catch {}
}
function measureBar() {
  document.documentElement.style.setProperty('--bar', document.querySelector('header').offsetHeight + 'px');
}
$('hideBtn').onclick = () => { setBar(false); $('showBtn').focus(); };
$('showBtn').onclick = () => { setBar(true); $('hideBtn').focus(); };
new ResizeObserver(measureBar).observe(document.querySelector('header'));
$('autoBtn').onclick = e => {
  showAuto = !showAuto; e.currentTarget.setAttribute('aria-pressed', showAuto);
  e.currentTarget.textContent = showAuto ? 'Auto-reviews: On' : 'Auto-reviews: Off';
  updateTopSummary(); AGENTS.forEach(rebuildIfChanged); renderPanel();
};
$('themeBtn').onclick = e => {
  const root = document.documentElement;
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = next; e.currentTarget.textContent = next === 'dark' ? 'Light' : 'Dark';
  applyTheme3D();
  try { localStorage.setItem('theme', next); } catch {}
};
$('pokeBtn').onclick = () => triggerAllGags3D();
$('strayBtn').onclick = () => triggerRunaway3D();
addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input,textarea,select')) setBar(document.querySelector('header').hidden);
  if (e.key === 'Escape') {
    if (showForm) closeForm();
    else if (selSub) { selSub = null; renderPanel(); }
    else if (selAgent) selectTarget(null);
  }
});

// ==================== TRUE 3D SCULPTED DIORAMA MOUNTAIN SKYLANDS ====================
function start3D() {
  const T = THREE;
  const cv = $('c');
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4));
  // Enable crisp 1024 shadow map ONLY on big sculpted mountains, cliffs & main bots (~30 low-poly meshes = fast + real 3D depth!)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const PI = Math.PI;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sc = new T.Scene();
  const cam = new T.PerspectiveCamera(31, 1, 0.3, 340);

  // Rich Cosmic Twilight 3-Point Diorama Lighting (Warm Golden Sun + Cosmic Violet Bounce + Cool Cyan Rim!)
  const hemi = new T.HemisphereLight('#ffe9d6', '#4c2a85', 0.72);
  const sun = new T.DirectionalLight('#ffdcb8', 0.98);
  sun.position.set(-16, 25, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 20, bottom: -16, far: 74 });
  const rimLight = new T.DirectionalLight('#67e8f9', 0.42);
  rimLight.position.set(18, 10, -16);
  sc.add(hemi, sun, rimLight);

  const matCache = {};
  const mat = (c, r = 0.55, flat = false, metal = 0.06) => {
    const k = `${c}_${r}_${flat}_${metal}`;
    return matCache[k] || (matCache[k] = new T.MeshStandardMaterial({ color: c, roughness: r, metalness: metal, flatShading: flat }));
  };
  const glow = (c, op = 1) => {
    const k = `g_${c}_${op}`;
    return matCache[k] || (matCache[k] = new T.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op }));
  };
  const dark = mat('#1c1438', 0.25);
  const steel = mat('#9b95c2', 0.35, false, 0.35);
  const wood = mat('#9c5a2b', 0.7, true);
  const iron = mat('#5b537d', 0.32, true);

  const geoCache = {};
  const geo = (k, fn) => geoCache[k] || (geoCache[k] = fn());
  const ball = (r, ws = 16, hs = 12) => geo('b' + [r, ws, hs], () => new T.SphereGeometry(r, ws, hs));
  const cyl = (a, b, h, seg = 14) => geo('c' + [a, b, h, seg], () => new T.CylinderGeometry(a, b, h, seg));
  const box = (w, h, d) => geo('bx' + [w, h, d], () => new T.BoxGeometry(w, h, d));
  const tor = (r, t, seg = 32) => geo('t' + [r, t, seg], () => new T.TorusGeometry(r, t, 10, seg));
  const rbox = (w, h, d, r) => geo('rb' + [w, h, d, r], () => {
    const s = new T.Shape(), e = Math.min(r, d / 2 - 0.01) * 0.55, a = w / 2 - r, b = h / 2 - r;
    s.absarc(a - e, b - e, r, 0, PI / 2); s.absarc(-a + e, b - e, r, PI / 2, PI);
    s.absarc(-a + e, -b + e, r, PI, PI * 1.5); s.absarc(a - e, -b + e, r, PI * 1.5, PI * 2);
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * e, bevelSize: e, bevelThickness: e, bevelSegments: 2, curveSegments: 4 });
    g.translate(0, 0, -(d - 2 * e) / 2);
    return g;
  });

  // Procedural Deterministic Vertex-Displaced 3D Craggy Rock / Mountain Sculptor!
  function sculptedCone(radius, height, radialSeg, heightSeg, seed, crag = 0.24, invert = false) {
    const g = new T.ConeGeometry(radius, height, radialSeg, heightSeg);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const hNorm = (y + height / 2) / height; // 0 at base, 1 at tip
      const ang = Math.atan2(z, x);
      const n1 = Math.sin(ang * 3 + seed * 1.7 + hNorm * 4.2);
      const n2 = Math.cos(ang * 5 - seed * 2.9 + hNorm * 6.5);
      if (hNorm < 0.94) {
        const scale = 1 + (n1 * 0.6 + n2 * 0.4) * crag * (1 - hNorm * 0.35);
        x *= scale;
        z *= scale;
        y += n1 * crag * 0.35;
      } else {
        // Offset mountain summit slightly so it looks natural, never a geometric Traffic Cone!
        x += Math.sin(seed) * radius * 0.14;
        z += Math.cos(seed) * radius * 0.14;
      }
      pos.setXYZ(i, x, invert ? -y : y, z);
    }
    if (invert) {
      // Flip triangle winding when inverted so normals face outward!
      const idx = g.index;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const tmp = idx.getX(i + 1);
          idx.setX(i + 1, idx.getX(i + 2));
          idx.setX(i + 2, tmp);
        }
      }
    }
    g.computeVertexNormals();
    return g;
  }

  function sculptedBoulder(radius, detail, seed) {
    const g = new T.DodecahedronGeometry(radius, detail);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = 1 + 0.22 * Math.sin(x * 2.7 + seed) * Math.cos(y * 3.1 - seed) + 0.14 * Math.sin(z * 4.1 + seed * 2);
      pos.setXYZ(i, x * n, y * n * 0.78, z * n);
    }
    g.computeVertexNormals();
    return g;
  }

  const put = (p, g, m, x = 0, y = 0, z = 0, shadow = false) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    o.receiveShadow = shadow;
    p.add(o);
    return o;
  };
  const grp = (p, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };

  // Every separate mesh costs a draw call. Parts that never move on their own are
  // merged into one mesh per joint, and the result is shared by equal bots.
  const bakedGeo = {}, bakedMat = {};
  function mergeMeshes(list) {
    const pos = [], nor = [], col = [];
    list.forEach(([o, m]) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      if (o.material.flatShading) g.computeVertexNormals();
      g.applyMatrix4(m);
      const c = o.material.color, n = g.attributes.position.count;
      pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
      const cs = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b; }
      col.push(cs);
    });
    const join = arrs => { const out = new Float32Array(arrs.reduce((n, a) => n + a.length, 0)); let at = 0; arrs.forEach(a => { out.set(a, at); at += a.length; }); return out; };
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(join(pos), 3));
    g.setAttribute('normal', new T.BufferAttribute(join(nor), 3));
    g.setAttribute('color', new T.BufferAttribute(join(col), 3));
    return g;
  }
  const canBake = (o, keep) => o.isMesh && !o.children.length && !keep.has(o) && !o.material.transparent && (o.material.isMeshBasicMaterial || (o.material.isMeshStandardMaterial && o.material.emissive.getHex() === 0));
  function bakeInto(target, list, key, plain = false, least = 2) {
    const groups = {};
    list.forEach(x => { const m = x[0].material, k = m.isMeshBasicMaterial ? 'glow' : `${plain ? 0.5 : m.roughness}_${plain ? 0.06 : m.metalness}_${x[0].castShadow}`; (groups[k] = groups[k] || []).push(x); });
    Object.entries(groups).forEach(([k, items]) => {
      if (items.length < least) return;
      const [r, m] = k.split('_');
      const id = key ? `${key}|${k}` : null;
      const g = (id && bakedGeo[id]) || mergeMeshes(items);
      if (id) bakedGeo[id] = g;
      const mk = `${r}_${m}`;
      const mt = bakedMat[mk] || (bakedMat[mk] = k === 'glow' ? new T.MeshBasicMaterial({ vertexColors: true }) : +r >= 0.4 ? new T.MeshLambertMaterial({ vertexColors: true }) /* matt parts: much cheaper to light */ : new T.MeshStandardMaterial({ vertexColors: true, roughness: +r, metalness: +m }));
      const o = new T.Mesh(g, mt);
      o.castShadow = items[0][0].castShadow; o.receiveShadow = items[0][0].receiveShadow;
      items.forEach(([x]) => x.parent.remove(x));
      target.add(o);
    });
  }
  /** Merge per joint, so limbs still move. */
  function bakeJoints(root, key, keep = []) {
    const skip = new Set(keep), joints = [];
    root.traverse(o => { if (!o.isMesh) joints.push(o); });
    joints.forEach((j, i) => bakeInto(j, j.children.filter(o => canBake(o, skip)).map(o => { o.updateMatrix(); return [o, o.matrix.clone()]; }), key && `${key}|${i}`, !!key));
  }
  /** Merge a whole still group into as few meshes as possible. */
  function bakeStill(root, moving = [], key = null) {
    const skip = new Set(moving.filter(Boolean)), list = [];
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    (function walk(g) { g.children.forEach(o => { if (skip.has(o)) return; if (canBake(o, skip)) list.push([o, inv.clone().multiply(o.matrixWorld)]); else walk(o); }); })(root);
    bakeInto(root, list, key, !!key, 1);
  }

  // Cosmic Twilight Starfield + Stylized Cloud-Sea Abyss below the Skylands!
  const starGeo = new T.BufferGeometry();
  const starPts = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) {
    starPts[i * 3] = rnd(-95, 95);
    starPts[i * 3 + 1] = rnd(-8, 44);
    starPts[i * 3 + 2] = rnd(-75, -18);
  }
  starGeo.setAttribute('position', new T.BufferAttribute(starPts, 3));
  const stars = new T.Points(starGeo, new T.PointsMaterial({ color: '#e9d5ff', size: 0.34, transparent: true, opacity: 0.75 }));
  sc.add(stars);

  // Subtle glowing cosmic horizon grid far below (`y = -7.5`) for rich 3D depth parallax!
  const abyssGrid = new T.GridHelper(170, 44, '#5b3fd1', '#261a5c');
  abyssGrid.position.y = -7.5;
  sc.add(abyssGrid);

  // Fluffy 3D Low-Poly Drifting Sky Clouds floating between and beneath the islands
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const cg = grp(sc, -44 + i * 11.5, -4.2 + (i % 3) * 1.1, -12 + (i % 3) * 11);
    const cm = mat('#f5f3ff', 0.9, true);
    put(cg, sculptedBoulder(1.35, 0, i + 1), cm, 0, 0, 0).scale.set(1.5, 0.55, 0.9);
    put(cg, sculptedBoulder(0.95, 0, i + 9), cm, 1.25, -0.1, 0.15).scale.set(1.2, 0.48, 0.85);
    put(cg, sculptedBoulder(0.85, 0, i + 17), cm, -1.1, -0.12, -0.1).scale.set(1.1, 0.45, 0.8);
    bakeStill(cg);
    return { cg, spd: 0.32 + (i % 3) * 0.14 };
  });

  // 3D Mountain Peak Builder (Rock base + optional Snowcap / Lava / Crystal Tip!)
  function addMountainPeak(parent, x, z, r, h, rockHex, capHex, seed) {
    const mg = grp(parent, x, 0.2, z);
    const mGeo = sculptedCone(r, h, 9, 4, seed, 0.28, false);
    put(mg, mGeo, mat(rockHex, 0.82, true), 0, h * 0.46, 0, true);
    if (capHex) {
      const capH = h * 0.38;
      const capGeo = sculptedCone(r * 0.43, capH, 9, 2, seed, 0.2, false);
      put(mg, capGeo, mat(capHex, 0.5, true), Math.sin(seed) * r * 0.08, h * 0.77, Math.cos(seed) * r * 0.08, false);
    }
    return mg;
  }

  // Sculpted Curved 3D Tropical Palm Tree
  function addCurvedPalm(parent, x, z, scFactor = 1, lean = 0.25) {
    const g = grp(parent, x, 0.25, z);
    g.scale.setScalar(scFactor);
    let cur = g;
    for (let s = 0; s < 4; s++) {
      const seg = grp(cur, 0, s === 0 ? 0 : 0.44, 0);
      seg.rotation.z = lean * 0.28;
      put(seg, cyl(0.13 - s * 0.02, 0.16 - s * 0.02, 0.48, 7), wood, 0, 0.24, 0, true);
      cur = seg;
    }
    const crown = grp(cur, 0, 0.48, 0);
    [-0.14, 0.14].forEach(cx => put(crown, ball(0.11, 8, 6), mat('#78350f', 0.8), cx, -0.05, 0.08));
    for (let i = 0; i < 6; i++) {
      const piv = grp(crown);
      piv.rotation.y = (i * 2 * PI) / 6;
      const frond = put(piv, sculptedCone(0.24, 1.25, 5, 2, i + 2, 0.12), mat('#22c55e', 0.62, true), 0.56, -0.06, 0, true);
      frond.rotation.z = -1.25;
    }
    return g;
  }

  // Multi-Tiered Low-Poly 3D Alpine Pine Tree
  function addAlpinePine(parent, x, z, scFactor = 1, snow = false) {
    const g = grp(parent, x, 0.25, z);
    g.scale.setScalar(scFactor);
    put(g, cyl(0.11, 0.15, 0.55, 7), wood, 0, 0.27, 0, false);
    const c1 = snow ? '#1e6b52' : '#15803d';
    const c2 = snow ? '#e2e8f0' : '#22c55e';
    put(g, sculptedCone(0.68, 1.05, 7, 2, x + 1, 0.14), mat(c1, 0.75, true), 0, 0.9, 0, true);
    put(g, sculptedCone(0.52, 0.92, 7, 2, z + 3, 0.14), mat(c1, 0.75, true), 0, 1.48, 0, true);
    put(g, sculptedCone(0.34, 0.72, 7, 2, x + 7, 0.12), mat(c2, 0.65, true), 0, 1.98, 0, false);
    return g;
  }

  function buildArm(root, m, x, y, len, cast = false) {
    const g = grp(root, x, y, 0);
    put(g, ball(0.19, 12, 10), steel);
    put(g, cyl(0.11, 0.11, len, 10), m, 0, -len / 2, 0, cast);
    put(g, ball(0.21, 12, 10), m, 0, -len, 0);
    g.hand = grp(g, 0, -len, 0);
    return g;
  }
  function buildEyes(h, y, z, gap, r) {
    return [-1, 1].map(s => {
      const e = put(h, ball(r, 12, 10), glow('#ffffff'), s * gap, y, z);
      e.scale.set(1, 1.35, 0.35);
      return e;
    });
  }

  function createBot(type, col, isMini = false) {
    const cast = !isMini;
    const b = { type, g: new T.Group(), legs: [] };
    const body = b.body = grp(b.g);
    const m = mat(col, 0.42);
    const h = b.head = grp(body);
    const bulbMat = isMini ? mat('#ffd02e') : new T.MeshStandardMaterial({ color: '#ffd02e', emissive: '#ff9900', emissiveIntensity: 0.2, roughness: 0.28 });

    if (type === 'claude') {
      put(body, rbox(1.75, 1.35, 1.2, 0.4), m, 0, 1.35, 0, cast);
      put(body, box(0.8, 0.38, 0.08), mat('#ffe3d6'), 0, 1.4, 0.61);
      h.position.y = 2.74;
      put(h, rbox(1.98, 1.28, 1.32, 0.42), m, 0, 0, 0, cast);
      put(h, box(1.5, 0.78, 0.12), dark, 0, 0, 0.65);
      b.eyes = buildEyes(h, 0, 0.75, 0.36, 0.13);
      b.ant = grp(h, 0, 0.64, 0);
      put(b.ant, cyl(0.05, 0.05, 0.45, 8), steel, 0, 0.22, 0);
      b.bulb = put(b.ant, ball(0.19, 12, 10), bulbMat, 0, 0.48, 0);
      [-0.45, 0.45].forEach(x => {
        const l = grp(body, x, 0.85, 0);
        put(l, cyl(0.19, 0.19, 0.5, 10), steel, 0, -0.28, 0);
        put(l, box(0.58, 0.32, 0.82), dark, 0, -0.5, 0.1, cast);
        b.legs.push(l);
      });
      b.arms = [buildArm(body, m, -1.08, 1.75, 0.8, cast), buildArm(body, m, 1.08, 1.75, 0.8, cast)];
    }
    if (type === 'codex') {
      put(body, rbox(1.36, 1.74, 1.1, 0.18), m, 0, 1.75, 0, cast);
      [0, 0.32, 0.64].forEach(y => put(body, box(0.8, 0.11, 0.06), dark, 0, 1.42 + y, 0.56));
      h.position.y = 3.34;
      put(h, rbox(1.54, 1.14, 1.14, 0.18), m, 0, 0, 0, cast);
      put(h, box(1.2, 0.6, 0.1), dark, 0, 0.04, 0.56);
      b.eyes = buildEyes(h, 0.04, 0.64, 0.28, 0.11);
      [-1, 1].forEach(s => { put(h, cyl(0.22, 0.22, 0.18, 12), steel, s * 0.86, 0, 0).rotation.z = PI / 2; });
      b.ant = grp(h, 0, 0.58, 0);
      b.bulb = put(b.ant, cyl(0.2, 0.25, 0.24, 14), bulbMat, 0, 0.12, 0);
      put(body, cyl(0.28, 0.3, 0.4, 12), steel, 0, 0.75, 0);
      put(body, rbox(1.48, 0.44, 1.28, 0.16), dark, 0, 0.4, 0, cast);
      b.arms = [buildArm(body, m, -0.88, 2.38, 0.98, cast), buildArm(body, m, 0.88, 2.38, 0.98, cast)];
    }
    if (type === 'anti') {
      b.fly = true;
      put(body, ball(0.98), m, 0, 1.75, 0, cast).scale.set(1, 0.92, 1);
      b.ring = put(body, tor(1.42, 0.095), mat('#dbeafe', 0.25), 0, 1.65, 0);
      b.ring.rotation.x = 1.35;
      h.position.y = 3.04;
      put(h, ball(0.82), m, 0, 0, 0, cast).scale.set(1.1, 0.85, 1);
      put(h, ball(0.7), dark, 0, 0, 0.3).scale.set(1.02, 0.66, 0.86);
      b.eyes = buildEyes(h, 0, 0.88, 0.27, 0.12);
      b.ant = grp(h, 0, 0.68, 0);
      b.bulb = put(b.ant, ball(0.17, 12, 10), bulbMat, 0, 0.16, 0);
      put(body, cyl(0.05, 0.4, 0.58, 16), mat('#93c5fd'), 0, 0.72, 0);
      b.arms = [buildArm(body, m, -1.02, 2.04, 0.62, cast), buildArm(body, m, 1.02, 2.04, 0.62, cast)];
    }
    return b;
  }

  const TOOLS = {
    hammer(h) { put(h, cyl(0.08, 0.08, 1.25, 8), wood, 0, 0, 0.58).rotation.x = PI / 2; put(h, box(0.82, 0.42, 0.42), iron, 0, 0, 1.2); },
    wrench(h) { put(h, box(0.2, 0.12, 1.25), steel, 0, 0, 0.58); put(h, tor(0.3, 0.11, 18), steel, 0, 0, 1.35).rotation.x = PI / 2; },
    saw(h) { put(h, box(0.36, 0.14, 0.36), wood, 0, -0.2, 0); put(h, box(0.4, 1.35, 0.05), mat('#e2e8f0', 0.25), 0, -1.0, 0); },
    torch(h) { put(h, cyl(0.11, 0.11, 0.78, 8), iron, 0, -0.38, 0); h.flame = put(h, cyl(0.01, 0.16, 0.58, 8), glow('#67e8f9'), 0, -1.0, 0); },
    lens(h) { put(h, cyl(0.08, 0.08, 0.78, 8), wood, 0, 0, 0.38).rotation.x = PI / 2; put(h, tor(0.4, 0.08, 18), iron, 0, 0, 1.1).rotation.x = PI / 2; put(h, cyl(0.36, 0.36, 0.03, 12), glow('#bae6fd'), 0, 0, 1.1); },
    brush(h) { put(h, cyl(0.08, 0.08, 0.88, 8), wood, 0, -0.4, 0); put(h, box(0.75, 0.38, 0.26), mat('#f43f5e'), 0, -0.96, 0); }
  };

  const sparks = Array.from({ length: 54 }, () => {
    const o = new T.Mesh(box(0.1, 0.1, 0.1), glow('#ffd02e'));
    o.visible = false; sc.add(o);
    return { o, life: 0, v: new T.Vector3() };
  });
  let spIx = 0;
  function emitSparks(pos, count, color = '#ffd02e', force = 1) {
    if (reducedMotion.matches) return;
    for (let i = 0; i < count; i++) {
      const s = sparks[spIx = (spIx + 1) % sparks.length];
      s.o.material = glow(color);
      s.o.position.copy(pos);
      s.v.set(rnd(-1.7, 1.7) * force, rnd(1.6, 3.6) * force, rnd(-1.7, 1.7) * force);
      s.life = 0.62; s.o.visible = true;
    }
  }

  const activeBubbles = [];
  function say(obj3d, text, yOffset = 2.4, ms = 2800) {
    while (activeBubbles.length >= 3) activeBubbles.shift().el.remove();
    const el = document.createElement('div');
    el.className = 'say'; el.textContent = text; el.style.visibility = 'hidden';
    $('says').append(el);
    activeBubbles.push({ el, obj: obj3d, y: yOffset, end: performance.now() + ms });
  }

  const wp = new T.Vector3();
  const holoMat = glow('#38bdf8', 0.44);
  const ringWaveGeo = new T.RingGeometry(0.35, 0.52, 28);
  const waterfallDrops = [];

  // ==================== SCULPT 3 REAL 3D DIORAMA MOUNTAIN SKYLANDS ====================
  // Palette harmonized directly with the crisp dark-indigo Draft 3 look (#15122b) the user liked!
  const BIOMES = [
    // 0: Claude — Warm Terracotta Sunset Mountains, Waterfall Lagoon & Golden Cove
    { cliffA: '#4a2633', cliffB: '#7c3f44', rim: '#eab676', turf: '#338f6c', mtn: '#8f4738', cap: '#ffb076', water: '#38bdf8' },
    // 1: Codex — Crisp Slate-Indigo Alpine Massif, Pine Forest & Striped Watchtower
    { cliffA: '#262d47', cliffB: '#3b466b', rim: '#94a3b8', turf: '#2c7a62', mtn: '#4c5980', cap: '#f8fafc', water: '#7dd3fc' },
    // 2: Antigravity — Deep Cosmic Cobalt Spire Mountains, Crystal Arch & Cyan Falls
    { cliffA: '#1c244f', cliffB: '#2b3a78', rim: '#60a5fa', turf: '#234785', mtn: '#3652b3', cap: '#bae6fd', water: '#67e8f9' }
  ];

  AGENTS.forEach((a, idx) => {
    const bm = BIOMES[idx];
    const anchor = a.anchor = grp(sc);
    const z = a.zone = grp(anchor);
    a.hoverLift = 0;

    // 1. DEEP 3D SCULPTED CRAGGY UNDER-CLIFF MASS (`y = 0` down to `y = -5.6`!)
    const hull = a.islandHull = grp(z);
    // Upper rocky strata shelf
    put(hull, sculptedCone(1.12, 1.9, 13, 3, idx * 5 + 1, 0.16, true), mat(bm.cliffB, 0.85, true), 0, -0.92, 0, true);
    // Deep tapering craggy spire root
    put(hull, sculptedCone(0.88, 3.8, 11, 4, idx * 7 + 2, 0.28, true), mat(bm.cliffA, 0.9, true), -0.05, -2.55, 0.04, true);
    // Asymmetric secondary hanging cliff spires
    put(hull, sculptedCone(0.42, 2.2, 8, 3, idx * 3 + 9, 0.26, true), mat(bm.cliffA, 0.9, true), -0.52, -1.9, 0.28, false);
    put(hull, sculptedCone(0.36, 1.8, 8, 3, idx * 3 + 14, 0.26, true), mat(bm.cliffB, 0.88, true), 0.56, -1.65, -0.22, false);

    // Sculpted Shoreline / Beach / Crystal Rim Cushion + Raised Grassy Meadow Plateau
    const rimGeo = sculptedCone(1.14, 0.52, 18, 2, idx + 21, 0.09, true);
    put(hull, rimGeo, mat(bm.rim, 0.72, true), 0, 0.02, 0, true);
    put(hull, cyl(1.03, 1.09, 0.32, 22), mat(bm.turf, 0.78, true), 0, 0.16, 0, true);

    // Detached Orbiting Floating Mini-Rock Satellites beside the under-cliff!
    a.floatRocks = [-1, 1].map((side, ri) => {
      const fr = grp(z);
      put(fr, sculptedCone(0.55, 1.15, 7, 2, idx * 9 + ri, 0.25, true), mat(bm.cliffA, 0.88, true), 0, -0.45, 0);
      put(fr, cyl(0.48, 0.54, 0.18, 9), mat(bm.turf, 0.8, true), 0, 0.14, 0);
      bakeStill(fr);
      return { fr, side, phase: ri * PI + idx };
    });

    // 2. TOWERING 3D MOUNTAIN RANGE, WATERFALL & BIOME LANDMARKS ON TOP (`a.scenery`)
    a.scenery = grp(z);

    if (idx === 0) {
      // CLAUDE BIOME: Twin Volcanic Sunset Mountains + Cascading Waterfall + Sandy Beach Cove + Curved Palms!
      a.mtnGroup = grp(a.scenery);
      addMountainPeak(a.mtnGroup, -1.5, -2.5, 2.35, 5.4, bm.mtn, bm.cap, 1.2);
      addMountainPeak(a.mtnGroup, 1.1, -2.8, 1.85, 4.2, '#7b3828', '#fbbf24', 3.7);
      addMountainPeak(a.mtnGroup, -3.1, -1.4, 1.35, 2.9, '#6b3428', null, 5.1);
      // Turquoise Lagoon Pool + Cascading Cliff Waterfall!
      put(a.mtnGroup, cyl(1.35, 1.4, 0.08, 16), glow('#38bdf8', 0.82), -0.3, 0.34, -1.55);
      const wf = put(a.mtnGroup, box(0.62, 3.3, 0.18), glow('#7dd3fc', 0.78), -0.3, 1.85, -2.1);
      wf.rotation.x = 0.16;
      // Curved tropical palms + wooden beach pier + boulders
      a.palm1 = addCurvedPalm(a.scenery, -3.8, 1.8, 1.05, -0.32);
      a.palm2 = addCurvedPalm(a.scenery, 3.7, -1.6, 0.92, 0.28);
      a.pier = put(a.scenery, box(1.5, 0.12, 0.72), wood, 4.6, 0.34, 1.1, true);
      put(a.scenery, sculptedBoulder(0.55, 0, 4), mat('#7c4a3a', 0.85, true), -3.2, 0.45, 2.5, true);

      // Animated waterfall foam droplets
      for (let d = 0; d < 8; d++) {
        const drop = put(a.mtnGroup, ball(0.14, 7, 6), glow('#e0f2fe', 0.85), -0.3 + rnd(-0.22, 0.22), 0.4, -1.8);
        waterfallDrops.push({ drop, topY: 3.3, botY: 0.36, x0: -0.3, z0: -2.25, z1: -1.45, phase: d / 8 });
      }
    }

    if (idx === 1) {
      // CODEX BIOME: Dramatic 3-Peak Snow-Capped Alpine Massif + Dense Pine Forest + Cliffside Lighthouse!
      a.mtnGroup = grp(a.scenery);
      addMountainPeak(a.mtnGroup, 0.0, -2.8, 2.65, 6.3, bm.mtn, bm.cap, 2.4);
      addMountainPeak(a.mtnGroup, -2.2, -2.2, 1.85, 4.5, '#475569', bm.cap, 6.2);
      addMountainPeak(a.mtnGroup, 2.3, -2.1, 1.65, 3.9, '#3f4c63', bm.cap, 8.9);
      // Alpine Pine Forest clusters
      addAlpinePine(a.scenery, -3.7, -0.6, 1.05, true);
      addAlpinePine(a.scenery, -4.1, 0.9, 0.82, false);
      addAlpinePine(a.scenery, 3.8, 1.4, 0.95, true);
      put(a.scenery, sculptedBoulder(0.62, 0, 11), mat('#64748b', 0.85, true), -2.9, 0.48, 2.6, true);
      // Cliffside Striped Inspection Lighthouse on a rocky promontory!
      const lh = a.lighthouse = grp(a.scenery, 3.5, 0.32, -1.4);
      put(lh, sculptedBoulder(0.75, 0, 19), mat('#475569', 0.85, true), 0, 0.25, 0, true);
      put(lh, cyl(0.28, 0.4, 1.35, 12), mat('#f8fafc'), 0, 1.05, 0, true);
      put(lh, cyl(0.32, 0.36, 0.38, 12), mat('#ef4444'), 0, 1.08, 0);
      put(lh, cyl(0.24, 0.24, 0.32, 12), glow('#fde047'), 0, 1.88, 0);
      put(lh, sculptedCone(0.34, 0.42, 10, 1, 1, 0.04), mat('#ef4444', 0.5, true), 0, 2.24, 0);
    }

    if (idx === 2) {
      // ANTIGRAVITY BIOME: Soaring Amethyst/Sapphire Crystal Spire Mountains + Glowing Waterfall + Levitating Arch!
      a.mtnGroup = grp(a.scenery);
      addMountainPeak(a.mtnGroup, -1.2, -2.6, 2.1, 5.8, '#312e81', '#818cf8', 4.1);
      addMountainPeak(a.mtnGroup, 1.5, -2.5, 1.9, 5.1, '#1e3a8a', '#67e8f9', 7.3);
      // Faceted Giant Glowing Crystal Spires jutting at dramatic angles!
      const sp1 = put(a.mtnGroup, sculptedCone(0.65, 3.8, 6, 2, 12, 0.08), mat('#38bdf8', 0.2, true, 0.25), -2.7, 1.9, -1.5, true);
      sp1.rotation.z = 0.28;
      const sp2 = put(a.mtnGroup, sculptedCone(0.55, 3.2, 6, 2, 15, 0.08), mat('#a855f7', 0.2, true, 0.25), 2.9, 1.6, -1.2, true);
      sp2.rotation.z = -0.26;
      // Glowing Portal Arch spanning behind Antigravity + Bioluminescent Waterfall spilling off front-right cliff!
      const arch = put(a.mtnGroup, tor(2.25, 0.11, 28), glow('#818cf8', 0.72), 0.15, 2.4, -2.35);
      arch.scale.set(1, 1.25, 0.5);
      put(a.scenery, cyl(1.2, 1.25, 0.08, 16), glow('#38bdf8', 0.8), 2.8, 0.34, 1.8);
      put(a.scenery, box(0.52, 2.4, 0.14), glow('#67e8f9', 0.75), 3.4, -0.78, 2.35);
      for (let d = 0; d < 7; d++) {
        const drop = put(a.scenery, ball(0.13, 7, 6), glow('#a5f3fc', 0.88), 3.4 + rnd(-0.18, 0.18), 0.2, 2.42);
        waterfallDrops.push({ drop, topY: 0.35, botY: -2.1, x0: 3.4, z0: 2.35, z1: 2.55, phase: d / 7 });
      }
      a.crystals = [0, 1, 2].map(k => {
        const cr = grp(a.scenery);
        put(cr, sculptedCone(0.28, 0.75, 5, 1, k, 0.05), mat('#67e8f9', 0.2, true), 0, 0.36, 0);
        put(cr, sculptedCone(0.28, 0.55, 5, 1, k + 3, 0.05, true), mat('#a855f7', 0.2, true), 0, -0.26, 0);
        return cr;
      });
    }

    [a.palm1, a.palm2].filter(Boolean).forEach(p => bakeStill(p));
    bakeStill(a.scenery, [...waterfallDrops.map(w => w.drop), a.palm1, a.palm2, ...(a.crystals || [])]);
    bakeStill(hull);
    hull.traverse(o => { o.userData = { a }; });

    // Central Sculpted Rock Dais for the Primary Big Bot (shifted forward slightly at z = +0.45 in front of the mountains!)
    const dais = put(z, sculptedCone(1.85, 0.55, 14, 2, idx + 30, 0.1, true), mat('#2d2258', 0.65, true), 0, 0.28, 0.35, true);
    dais.userData = { a };

    a.big = createBot(a.id, a.col, false);
    bakeJoints(a.big.g, null, [a.big.bulb, a.big.ring, ...a.big.eyes]);
    a.big.g.position.set(0, 0.48, 0.35);
    z.add(a.big.g);
    a.big.g.traverse(o => { o.userData = { a }; });

    // Working Rig: Holo-Keyboard + Ascending 3D Thinking Cloud & Spinning Cog
    a.holoDesk = grp(z, 0, 1.82, 1.55);
    put(a.holoDesk, box(1.52, 0.06, 0.54), holoMat).rotation.x = 0.28;
    a.keySparks = [-0.42, 0, 0.42].map(x => put(a.holoDesk, box(0.11, 0.11, 0.11), glow('#67e8f9'), x, 0.16, 0));

    a.thinkRig = grp(z, 1.25, 4.35, 0.55);
    a.thinkDots = [0, 1, 2].map(k => put(a.thinkRig, ball(0.11 + k * 0.065, 12, 10), glow('#a5f3fc'), k * 0.26, k * 0.34, 0));
    a.thinkGear = put(a.thinkRig, tor(0.34, 0.055, 20), glow('#38bdf8'), 0.78, 0.92, 0);

    // Waiting Rig: Ringing Alarm Bell + Expanding Golden Sonar Waves
    a.ringRig = grp(z, 0, idx === 1 ? 4.88 : 4.58, 0.35);
    a.ringWaves = [0, 1].map(() => {
      const rw = new T.Mesh(ringWaveGeo, new T.MeshBasicMaterial({ color: '#ffd02e', transparent: true, opacity: 0, side: T.DoubleSide }));
      rw.rotation.x = -PI / 2;
      a.ringRig.add(rw);
      return rw;
    });
    a.bellBadge = grp(a.ringRig, 1.3, -0.15, 0.2);
    put(a.bellBadge, cyl(0.08, 0.32, 0.42, 14), mat('#ffd02e', 0.25), 0, 0.1, 0);
    put(a.bellBadge, ball(0.11, 10, 8), dark, 0, -0.14, 0);

    if (idx === 0) {
      a.prop = grp(a.big.arms[0].hand, 0, -0.1, 0.35);
      put(a.prop, cyl(0.22, 0.19, 0.42, 14), mat('#ffffff'));
      put(a.prop, cyl(0.18, 0.18, 0.04, 12), mat('#3e2723'), 0, 0.2, 0);
      put(a.prop, tor(0.13, 0.035, 16), mat('#ffffff'), -0.24, 0, 0);
    }
    if (idx === 1) {
      a.prop = grp(a.big.arms[1].hand);
      put(a.prop, cyl(0.09, 0.09, 1.75, 10), wood, 0, 0, 0.8).rotation.x = PI / 2;
      put(a.prop, cyl(0.46, 0.46, 0.85, 16), mat('#34d399', 0.35), 0, 0, 1.75);
      a.prop.visible = false;
      a.wave = put(z, new T.RingGeometry(0.8, 1.05, 36), new T.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0, side: T.DoubleSide }), 0, 0.36, 0.35);
      a.wave.rotation.x = -PI / 2;
    }

    a.depot = grp(z);
    [[0, 0.26, 0, '#f59e0b'], [0.6, 0.24, 0.12, '#34d399'], [0.24, 0.74, 0.05, '#f472b6']].forEach(([x, y, q, c]) =>
      put(a.depot, box(0.5, 0.45, 0.5), mat(c), x, y, q)
    );

    const lassoGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 2.3, 0.35), new T.Vector3(0, 0.8, 2)]);
    a.lasso = new T.Line(lassoGeo, new T.LineBasicMaterial({ color: '#ffd02e' }));
    a.lasso.visible = false; z.add(a.lasso);
    a.lassoRing = put(z, tor(0.92, 0.07, 24), glow('#ffd02e'), 0, 0.7, 0);
    a.lassoRing.rotation.x = PI / 2; a.lassoRing.visible = false;

    a.drones = [];
    a.carts = [];
  });

  function largestAngleGap(carts) {
    const sorted = carts.map(c => ((c.ang % (2 * PI)) + 2 * PI) % (2 * PI)).sort((x, y) => x - y);
    let bestGap = 0, bestAt = 0;
    sorted.forEach((x, i) => {
      const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * PI;
      if (next - x > bestGap) { bestGap = next - x; bestAt = x + (next - x) / 2; }
    });
    return bestAt;
  }

  /** Busy helpers first, then the newest finished ones: at most 3 per rover and 9 per island. */
  function drawnSubs(vProjs) {
    const pick = vProjs.map(p => p.vJobs.flatMap(j => j.subs).sort((x, y) => (x.s !== W) - (y.s !== W) || y.updated - x.updated).slice(0, 3));
    const out = new Set();
    for (let i = 0; i < 3; i++) pick.forEach(l => { if (l[i] && out.size < 9) out.add(l[i].id); });
    return out;
  }

  rebuildAgent3D = a => {
    a.drones.forEach(d => a.zone.remove(d));
    const vBg = a.scheduled.slice(0, 3);
    a.drones = vBg.map(() => {
      const d = grp(a.zone);
      const mini = createBot(a.id, '#c4b5fd', true);
      bakeJoints(mini.g, `${a.id}|sat`, [mini.ring]);
      mini.g.scale.setScalar(0.25); d.add(mini.g);
      d.rotor = put(d, box(1.22, 0.04, 0.12), steel, 0, 1.15, 0);
      d.traverse(o => { o.userData = { a }; });
      return d;
    });

    const old = a.carts;
    const vProjs = visProjects(a).slice(0, 5);
    const oldMinis = {}; old.forEach(c => c.minis.forEach(k => { oldMinis[k.s.id] = k; }));
    const drawn = drawnSubs(vProjs);
    a.carts = vProjs.map((vp, idx) => {
      const was = old.find(c => c.pname === vp.n);
      // Keep rovers roaming along the spacious front/side meadow & beach arc (`0.12*PI .. 0.88*PI`) in front of the mountains!
      const startAng = PI * (0.2 + (idx / Math.max(1, vProjs.length - 1 || 1)) * 0.6);
      const c = {
        p: vp, pname: vp.n, a, st: projState(vp),
        g: grp(a.zone),
        ang: was ? was.ang : startAng,
        dir: idx % 2 === 0 ? 1 : -1,
        go: true, until: rnd(1.5, 4.5),
        wheels: [], minis: [], hd: 0,
        born: was || !old.length ? 0 : performance.now()
      };

      const body = c.body = grp(c.g);
      const pColor = PCOL[vp.n] || '#8b5cf6';
      const pMat = mat(pColor);
      put(body, box(1.48, 0.36, 0.94), pMat, 0, 0.5, 0, true);
      put(body, box(1.2, 0.14, 0.74), mat('#fff8ed'), 0, 0.73, 0);

      [[-0.48, 0.46], [0.48, 0.46], [-0.48, -0.46], [0.48, -0.46]].forEach(([x, q]) => {
        const w = grp(c.g, x, 0.28, q);
        put(w, cyl(0.27, 0.27, 0.17, 14), dark).rotation.x = PI / 2;
        put(w, box(0.09, 0.38, 0.18), mat('#fff8ed'));
        bakeJoints(w, 'wheel'); c.wheels.push(w);
      });
      [-0.21, 0.21].forEach(q => {
        put(body, ball(0.11, 10, 8), glow('#ffffff'), 0.76, 0.58, q).scale.set(0.4, 1.15, 1);
        put(body, ball(0.05, 8, 6), dark, 0.81, 0.58, q);
      });

      bakeJoints(body, `cart|${pColor}`);
      vp.vJobs.slice(0, 3).forEach((j, k) => {
        const jc = j.s === N ? '#ffd02e' : j.s === W ? '#5eead4' : '#d8cef8';
        const crate = put(body, box(0.44, 0.38, 0.44), mat(jc), -0.36 + k * 0.48, 1.0, 0);
        crate.rotation.y = k * 0.26; crate.job = j;
      });
      put(body, cyl(0.03, 0.03, 1.35, 8), steel, -0.66, 1.32, -0.32);
      c.flag = put(body, box(0.54, 0.3, 0.04), projState(vp) === N ? mat('#ffd02e') : pMat, -0.38, 1.84, -0.32);
      body.traverse(o => { o.userData = { a, pname: vp.n, j: o.job || bestJob(vp.vJobs) }; });

      c.tag = document.createElement('button');
      c.tag.className = 'ptag' + (projState(vp) === N ? ' wait' : '');
      c.tag.dataset.pname = vp.n;
      c.tag.textContent = '📁 ' + vp.n;
      c.tag.style.visibility = 'hidden';
      c.tag.onmouseenter = () => { hoveredProjName = vp.n; syncProjHighlights(); };
      c.tag.onmouseleave = () => { hoveredProjName = null; syncProjHighlights(); };
      c.tag.onclick = () => selectTarget(a, vp.n, bestJob(vp.vJobs), null, false);
      $('projTags').append(c.tag);

      vp.vJobs.forEach(j => j.subs.filter(s => drawn.has(s.id)).forEach(s => {
        const slot = c.minis.length;
        const k = createBot(a.id, s.col, true);
        k.g.scale.setScalar(0.37);
        a.zone.add(k.g);
        TOOLS[s.tool]?.(k.arms[1].hand);
        bakeStill(k.head, [], `${a.id}|${s.col}|head`); // a helper's antenna does not move by itself
        bakeJoints(k.g, `${a.id}|${s.col}|${s.tool}`, [k.ring, k.arms[1].hand.flame]);
        k.carryBox = put(k.arms[0].hand, box(0.64, 0.54, 0.64), mat('#f59e0b'), 0, -0.2, 0.2);
        k.carryBox.visible = false;
        Object.assign(k, { s, j, slot, c, ph: Math.random(), mode: 'work', until: rnd(4, 10), x: null, z: 0, hd: 0, oops: 0, poke: 0, lp: 0 });
        const wasMini = oldMinis[s.id]; if (wasMini) Object.assign(k, { x: wasMini.x, z: wasMini.z, hd: wasMini.hd, ph: wasMini.ph });
        k.g.traverse(o => { o.userData = { a, pname: vp.n, j, k, sub: s }; });
        c.minis.push(k);
      }));
      return c;
    });

    old.forEach(c => { a.zone.remove(c.g); c.minis.forEach(k => a.zone.remove(k.g)); c.tag.remove(); });
    if (archReady) layoutArchipelago();
  };

  let W_PX = innerWidth, H_PX = innerHeight, lay = (innerWidth / innerHeight) > 1.22 ? 0 : (innerWidth / innerHeight) > 0.74 ? 1 : 2;
  let yaw = 0, pitch = 0.25, zoom = 1, dragX = null, dragY = null, moved = 0;
  let hoveredIsland = null, archReady = false;
  const eye = new T.Vector3(0, 11, 44), look = new T.Vector3();
  const tE = new T.Vector3(), tL = new T.Vector3(), projV = new T.Vector3();
  const ARCH_Y = [0.15, 0.95, -0.1];

  AGENTS.forEach(rebuildAgent3D);
  archReady = true;

  pokeSub3D = s => {
    const k = AGENTS.flatMap(a => a.carts).flatMap(c => c.minis).find(m => m.s.id === s.id);
    if (k) { k.poke = performance.now(); say(k.g, pickNoRepeat('yes', YES), 2.0, 2400); }
  };
  triggerAllGags3D = () => { AGENTS.forEach((a, i) => { setTimeout(() => { a.reactAt = performance.now(); }, i * 220); }); };

  function startRunaway(targetAgent) {
    const pool = (targetAgent ? [targetAgent] : AGENTS).filter(a => a.carts.length > 0 && (!selAgent || selAgent === a));
    if (!pool.length) return;
    const a = pool[Math.floor(Math.random() * pool.length)];
    const c = a.carts[Math.floor(Math.random() * a.carts.length)];
    if (c.stray) return;
    const dirX = a.anchor.position.x < -1 ? 1 : a.anchor.position.x > 1 ? -1 : (Math.random() < 0.5 ? -1 : 1);
    c.stray = { t0: performance.now(), dirX, yelled: false };
  }
  triggerRunaway3D = () => startRunaway(selAgent);

  applyTheme3D = () => {
    const light = document.documentElement.dataset.theme === 'light';
    sc.fog = new T.Fog(light ? '#dcd3ff' : '#181138', light ? 70 : 55, light ? 190 : 132);
    renderer.setClearColor(0x000000, light ? 0 : 1); // light: the page's own sky shows through
    hemi.color.set(light ? '#ffffff' : '#ffe9d6'); hemi.groundColor.set(light ? '#a99be0' : '#4c2a85'); hemi.intensity = light ? 0.85 : 0.72;
    abyssGrid.visible = !light;
    stars.visible = !light;
  };
  applyTheme3D();

  function islandOuterRadius(a) {
    const pc = Math.max(1, a.carts ? a.carts.length : visProjects(a).length);
    const baseR = Math.min(5.0, 3.3 + pc * 0.42);
    return (baseR + 1.2) * 1.16 + 1.5; // includes rim + orbiting cliff rocks so circles NEVER overlap!
  }

  function layoutArchipelago() {
    const r0 = islandOuterRadius(AGENTS[0]);
    const r1 = islandOuterRadius(AGENTS[1]);
    const r2 = islandOuterRadius(AGENTS[2]);
    const GAP = 3.6; // Guaranteed open sky gap between every skyland regardless of how many projects enlarge!
    if (lay === 0) {
      AGENTS[0].anchor.position.set(-(r1 + r0 + GAP), ARCH_Y[0], 1.2);
      AGENTS[1].anchor.position.set(0, ARCH_Y[1], -1.8);
      AGENTS[2].anchor.position.set(+(r1 + r2 + GAP), ARCH_Y[2], 1.2);
    } else if (lay === 1) {
      const side = Math.max(r0, r2) + 2.2;
      AGENTS[0].anchor.position.set(-side, ARCH_Y[0], -6.5);
      AGENTS[1].anchor.position.set(+side, ARCH_Y[1], -6.5);
      AGENTS[2].anchor.position.set(0, ARCH_Y[2], 7.5);
    } else {
      AGENTS[0].anchor.position.set(0, ARCH_Y[0], -(r1 + r0 + GAP));
      AGENTS[1].anchor.position.set(0, ARCH_Y[1], 0);
      AGENTS[2].anchor.position.set(0, ARCH_Y[2], +(r1 + r2 + GAP));
    }
  }

  function onResize() {
    W_PX = innerWidth; H_PX = innerHeight;
    renderer.setSize(W_PX, H_PX, false);
    cam.aspect = W_PX / H_PX;
    lay = cam.aspect > 1.22 ? 0 : cam.aspect > 0.74 ? 1 : 2;
    layoutArchipelago();
    cam.updateProjectionMatrix();
  }
  onResize();
  addEventListener('resize', onResize);

  const ray = new T.Raycaster();
  function hitTest(e) {
    ray.setFromCamera(new T.Vector2((e.clientX / W_PX) * 2 - 1, 1 - (e.clientY / H_PX) * 2), cam);
    const roots = AGENTS.filter(a => a.anchor.visible).map(a => a.zone);
    for (const h of ray.intersectObjects(roots, true)) {
      if (h.object.userData && h.object.userData.a) return h.object.userData;
    }
    return null;
  }

  cv.onpointerdown = e => { dragX = e.clientX; dragY = e.clientY; moved = 0; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => {
    if (dragX === null) { hoverAt = e; return; }
    drag(e);
  };
  let hoverAt = null, lastHover = 0;
  function hover(e) { // at most ten times a second: finding what is under the mouse is costly
      const u = hitTest(e);
      cv.style.cursor = u ? 'pointer' : 'grab';
      hoveredIsland = u?.a || null;
      const nextP = u?.pname || null;
      if (nextP !== hoveredProjName) { hoveredProjName = nextP; syncProjHighlights(); }
  }
  function drag(e) {
    const dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    yaw -= dx * 0.005;
    pitch = Math.max(0.10, Math.min(0.58, pitch + dy * 0.0035)); // Full 3D vertical tilt & horizontal orbit!
    if (!selAgent) yaw = Math.max(-0.88, Math.min(0.88, yaw));
  }
  cv.onpointerup = e => {
    dragX = null; dragY = null;
    if (moved < 7) {
      const u = hitTest(e);
      if (u) {
        if (u.sub) selectTarget(u.a, u.pname, u.j, u.sub, true);
        else if (u.pname) selectTarget(u.a, u.pname, u.j, null, true);
        else selectTarget(u.a, null, null, null, true);
      }
    }
  };
  cv.onpointercancel = () => { dragX = null; dragY = null; };
  cv.onwheel = e => { e.preventDefault(); zoom = Math.max(0.62, Math.min(1.5, zoom * (1 + e.deltaY * 0.001))); };

  const turnAngle = (cur, target, k) => cur + Math.atan2(Math.sin(target - cur), Math.cos(target - cur)) * k;

  function placeLabel(el, obj, yOff, show) {
    if (!show || !el) { if (el) el.style.visibility = 'hidden'; return; }
    obj.getWorldPosition(projV);
    projV.y += yOff;
    projV.project(cam);
    if (projV.z > 1) { el.style.visibility = 'hidden'; return; }
    const x = Math.max(76, Math.min(W_PX - 76, (projV.x + 1) * 0.5 * W_PX));
    const y = Math.max(66, Math.min(H_PX - 18, (1 - projV.y) * 0.5 * H_PX));
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
    el.style.visibility = 'visible';
  }

  function resetBotPose(b, t) {
    b.arms[0].rotation.set(0, 0, -0.18); b.arms[1].rotation.set(0, 0, 0.18);
    b.body.position.set(0, b.fly ? 0.36 + Math.sin(t * 2.1) * 0.11 : 0.12, 0);
    b.body.rotation.set(0, 0, 0); b.head.rotation.set(0, 0, 0);
    b.legs.forEach(l => { l.rotation.x = 0; });
    if (b.ant) b.ant.rotation.set(0, 0, 0);
    if (b.ring) { b.ring.rotation.set(1.35, 0, t * 1.4); b.ring.scale.setScalar(1); }
  }
  function animateWalk(b, t, speed) {
    const q = Math.sin(t * speed);
    b.legs.forEach((l, i) => { l.rotation.x = (i ? q : -q) * 0.82; });
    b.arms[0].rotation.x = q * 0.78; b.arms[1].rotation.x = -0.88 - q * 0.3;
    b.body.rotation.x = b.fly ? 0.32 : 0.11;
    if (b.type === 'codex') b.body.rotation.z = q * 0.09;
    else b.body.position.y += Math.abs(q) * 0.12;
  }
  function animateToolWork(k, t, now) {
    const r = k.arms[1], l = k.arms[0], p = (t * 1.5 + k.ph) % 1;
    l.rotation.x = -0.7;
    if (k.s.tool === 'hammer') {
      r.rotation.x = p < 0.68 ? -0.8 - (2 * p) / 0.68 : -2.8 + (2 * (p - 0.68)) / 0.32;
      k.head.rotation.x = 0.2;
      if (p < k.lp) {
        r.hand.getWorldPosition(wp); emitSparks(wp, 4, '#ffd02e');
        if (Math.random() < 0.04) { k.oops = now; if (k.c.a === selAgent) say(k.g, pickNoRepeat('ouch', OUCH), 1.9, 2300); }
      }
    } else if (k.s.tool === 'wrench') {
      const q = Math.sin(t * 4.2 + k.ph * 6); r.rotation.x = -1.4; r.hand.rotation.y = q * 0.9; k.body.rotation.z = q * 0.13; k.head.rotation.z = -q * 0.15;
    } else if (k.s.tool === 'saw') {
      const q = Math.sin(t * 11 + k.ph * 6); r.rotation.x = -1.15 + q * 0.32; k.body.rotation.x = 0.12 + q * 0.07;
      if (q > 0.92) { r.hand.getWorldPosition(wp); emitSparks(wp, 1, '#fde68a', 0.6); }
    } else if (k.s.tool === 'torch') {
      r.rotation.x = -1.3 + Math.sin(t * 2.2) * 0.12; k.head.rotation.x = 0.25;
      if (r.hand.flame) r.hand.flame.scale.setScalar(0.72 + Math.random() * 0.55);
      if (Math.random() < 0.2) { r.hand.getWorldPosition(wp); emitSparks(wp, 1, '#67e8f9', 0.75); }
    } else if (k.s.tool === 'lens') {
      r.rotation.x = -1.6 + Math.sin(t * 1.7 + k.ph * 6) * 0.25; r.rotation.z = Math.sin(t * 1.3) * 0.28; k.head.rotation.x = 0.3;
    } else if (k.s.tool === 'brush') {
      const q = Math.sin(t * 5 + k.ph * 6); r.rotation.x = -1.5 + q * 0.6; k.head.rotation.x = -q * 0.15;
    }
    k.lp = p;
  }

  // Draw fewer pixels when this computer cannot keep up, and shadows every third frame.
  let prev = 0, ratio = Math.min(devicePixelRatio, 1.4), slowFor = 0, frames = 0;
  renderer.shadowMap.autoUpdate = false;
  function keepSmooth(raw) {
    renderer.shadowMap.needsUpdate = frames++ % 3 === 0;
    slowFor = raw > 0.036 ? slowFor + 1 : Math.max(0, slowFor - 2);
    if (slowFor > 45 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.2); slowFor = 0; renderer.setPixelRatio(ratio); renderer.setSize(W_PX, H_PX, false); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (plainMode) return;
    const raw = Math.min(0.5, (now - prev) / 1000);
    const dt = reducedMotion.matches ? 0 : Math.min(0.05, raw);
    const t = reducedMotion.matches ? 0 : now / 1000;
    const halfFov = Math.tan((cam.fov * PI) / 360);
    prev = now;
    keepSmooth(raw);
    if (hoverAt && now - lastHover > 100) { lastHover = now; hover(hoverAt); hoverAt = null; }

    clouds.forEach(c => { c.cg.position.x += dt * c.spd; if (c.cg.position.x > 48) c.cg.position.x = -48; });

    // Animate Cascading Waterfall Droplets
    waterfallDrops.forEach(w => {
      const p = (t * 1.15 + w.phase) % 1;
      w.drop.position.y = w.topY - p * (w.topY - w.botY);
      w.drop.position.z = w.z0 + p * (w.z1 - w.z0);
      w.drop.scale.setScalar(0.75 + Math.sin(p * PI) * 0.65);
    });

    // Cinematic 3D Camera Auto-Fit (shows full mountain peaks + under-cliffs, 100% inside window!)
    if (selAgent) {
      const p = selAgent.anchor.position;
      const panelFrac = W_PX > 820 ? Math.min(0.54, 465 / W_PX) : 0;
      const fitW = 8.6 / (halfFov * cam.aspect * (1 - panelFrac));
      const D = (W_PX > 820 ? Math.max(20.5, fitW) : lay === 2 ? 33 : 25) * zoom;
      tL.set(p.x, p.y + (W_PX > 820 ? 1.15 : -2.5), p.z);
      tE.set(p.x + Math.sin(yaw) * D * Math.cos(pitch), p.y + D * Math.sin(pitch) + 1.2, p.z + Math.cos(yaw) * D * Math.cos(pitch));
      cam.setViewOffset(W_PX, H_PX, W_PX > 820 ? 222 : 0, 0, W_PX, H_PX);
    } else {
      const spanLeft = Math.abs(AGENTS[0].anchor.position.x) + islandOuterRadius(AGENTS[0]);
      const spanRight = Math.abs(AGENTS[2].anchor.position.x) + islandOuterRadius(AGENTS[2]);
      const maxOuterX = lay === 0 ? Math.max(spanLeft, spanRight) : lay === 1 ? Math.abs(AGENTS[0].anchor.position.x) + islandOuterRadius(AGENTS[0]) : islandOuterRadius(AGENTS[1]) + 2;
      const D = Math.max([36, 40, 56][lay], (maxOuterX / (halfFov * cam.aspect)) * 1.07) * zoom;
      const el = lay === 0 ? pitch : [0.25, 0.45, 0.82][lay];
      const oz = [0.2, -0.5, -2.0][lay];
      tL.set(0, [0.95, 0.7, 0.3][lay], oz);
      tE.set(Math.sin(yaw) * D * Math.cos(el), D * Math.sin(el) + 0.9, Math.cos(yaw) * D * Math.cos(el) + oz);
      cam.clearViewOffset();
    }
    const camK = reducedMotion.matches ? 1 : 1 - Math.exp(-raw * 5);
    eye.lerp(tE, camK); look.lerp(tL, camK);
    cam.position.copy(eye); cam.lookAt(look);

    AGENTS.forEach((a, idx) => {
      const solo = selAgent === a;
      a.anchor.visible = !selAgent || solo;
      a.grow = (a.grow || 0) + ((solo ? 1 : 0) - (a.grow || 0)) * (reducedMotion.matches ? 1 : 1 - Math.exp(-raw * 4));

      // Floating Mountain Skyland Levitation + Mouse-Hover Lift!
      const isHovered = hoveredIsland === a || solo;
      a.hoverLift += ((isHovered ? 0.65 : 0) - a.hoverLift) * (reducedMotion.matches ? 1 : 1 - Math.exp(-raw * 7));
      a.zone.position.y = Math.sin(t * 1.25 + idx * 2.1) * 0.28 + a.hoverLift;
      a.zone.rotation.z = Math.sin(t * 0.85 + idx * 1.7) * 0.018;

      // Dynamic Skyland Scaling (bounded so neighbors stay balanced!)
      const pCount = Math.max(1, a.carts.length);
      const baseR = Math.min(5.0, 3.3 + pCount * 0.42);
      const unitScale = Math.max(0.62, Math.min(1.0, 1.1 - pCount * 0.09)) * (1 + a.grow * 0.14);
      const rx = baseR + a.grow * 1.85;
      const rz = baseR * 0.88 + a.grow * 1.6;

      // Scale BOTH width AND deep 3D under-cliff depth proportionally so it stays a chunky 3D rock mountain!
      a.islandHull.scale.set(rx + 1.2, 1.05 + rx * 0.14, rz + 1.2);
      a.scenery.scale.setScalar((rx / 4.4) * 0.96);
      a.depot.position.set(-rx * 0.68, 0.26, 0.4);

      // Orbiting Detached Mini-Rock Satellites
      a.floatRocks.forEach(rObj => {
        const ra = rObj.side * 1.9 + Math.sin(t * 0.4 + rObj.phase) * 0.25;
        rObj.fr.position.set(Math.cos(ra) * (rx + 2.05), -0.85 + Math.sin(t * 1.9 + rObj.phase) * 0.35, Math.sin(ra) * (rz + 1.5));
        rObj.fr.rotation.y = t * 0.35 * rObj.side;
      });
      if (a.palm1) { a.palm1.rotation.z = Math.sin(t * 1.8) * 0.04; a.palm2.rotation.z = Math.cos(t * 2.1) * 0.04; }
      if (a.crystals) {
        a.crystals.forEach((cr, ci) => {
          const ca = t * 0.65 + (ci * 2 * PI) / 3;
          cr.position.set(Math.cos(ca) * 4.9, 0.8 + Math.sin(t * 2.6 + ci) * 0.32, Math.sin(ca) * 4.2);
          cr.rotation.y = t * 1.3 + ci;
        });
      }

      if (dt && !a.carts.some(c => c.stray) && Math.random() < dt * 0.032) startRunaway(a);
      let activeStray = null;

      // 1. Roaming Project Rovers along the Front Beach / Meadow Cove Arc (`0.08*PI .. 0.92*PI` so they never clip into the back mountains!)
      a.carts.forEach(c => {
        const wait = c.st === N;
        const frontAngle = PI / 2;
        if (dt) {
          if (wait) {
            const diff = frontAngle - c.ang;
            c.go = Math.abs(diff) > 0.06;
            c.dir = Math.sign(diff) || 1;
          } else if ((c.until -= dt) < 0) {
            c.go = !c.go;
            c.until = c.go ? rnd(2.2, 5.0) : rnd(3.2, 6.8);
            if (c.go && Math.random() < 0.3) c.dir *= -1;
          }
          if (c.go) {
            let nextAng = c.ang + c.dir * dt * 0.36;
            // Bounce off mountain foothills at back of island (`0.06*PI` and `0.94*PI`)!
            if (nextAng < PI * 0.07 || nextAng > PI * 0.93) {
              c.dir *= -1;
              nextAng = Math.max(PI * 0.08, Math.min(PI * 0.92, nextAng));
            }
            const blocked = a.carts.some(o => o !== c && Math.abs(o.ang - nextAng) < 0.52 && Math.sign(o.ang - c.ang) === c.dir);
            if (blocked && !wait) { c.dir *= -1; c.go = false; c.until = rnd(1, 2.4); c.roll = 0; }
            else if (!blocked) { c.ang = nextAng; c.roll = c.dir; }
            else c.roll = 0;
          } else c.roll = 0;
        }

        let cx = Math.cos(c.ang) * rx * 0.86;
        let cz = 0.35 + Math.sin(c.ang) * rz * 0.82;
        let face = Math.atan2(-Math.cos(c.ang) * rz * c.dir, -Math.sin(c.ang) * rx * c.dir);

        if (c.stray && dt) {
          const sp = (now - c.stray.t0) / 2800;
          if (sp >= 1) c.stray = null;
          else {
            const outDist = sp < 0.42 ? (sp / 0.42) * 3.9 : (1 - ((sp - 0.42) / 0.58) ** 0.75) * 3.9;
            cx = c.stray.dirX * (rx * 0.72 + outDist);
            cz = 1.15 + Math.sin(sp * PI * 3) * 0.45;
            face = sp < 0.42 ? (c.stray.dirX > 0 ? PI / 2 : -PI / 2) : (c.stray.dirX > 0 ? -PI / 2 : PI / 2) + Math.sin(sp * 34) * 0.24;
            if (sp >= 0.42) {
              activeStray = c;
              if (!c.stray.yelled) {
                c.stray.yelled = true;
                say(a.big.g, pickNoRepeat('yboss', YANK_BOSS), 5.0, 2700);
                say(c.g, pickNoRepeat('ycart', YANK_CART), 2.2, 2400);
              }
            }
          }
        }

        c.hd = dt ? turnAngle(c.hd, face, 0.16) : face;
        const drop = c.born && dt ? Math.min(1, (now - c.born) / 850) : 1;
        c.g.position.set(cx, 0.28 + (1 - drop) ** 2 * 6.5, cz);
        c.g.rotation.y = c.hd;
        const isMatched = hoveredProjName === c.pname || (solo && selProjName === c.pname);
        c.g.scale.setScalar(unitScale * (isMatched ? 1.12 : 1));
        c.x = cx; c.z = cz;

        c.body.position.y = c.roll ? Math.abs(Math.sin(t * 9 + c.ang)) * 0.06 : 0;
        if (wait && !c.roll) c.body.position.y = Math.abs(Math.sin(t * 4.5)) * 0.15;
        c.wheels.forEach(w => { if (c.roll) w.rotation.z -= dt * 4.8; });
        c.flag.rotation.y = Math.sin(t * 5 + c.ang) * 0.35;
        placeLabel(c.tag, c.g, 2.35, solo || hoveredProjName === c.pname);

        // 2. Mini-Clone Helpers
        c.minis.forEach(k => {
          const sa = c.hd + PI / 2 + (c.minis.length > 1 ? (k.slot * 2 * PI) / c.minis.length : 0) + 0.45;
          const sx = cx + Math.sin(sa) * 1.25;
          const sz = Math.max(-0.2, cz + Math.cos(sa) * 1.05);
          if (k.x === null) { k.x = sx; k.z = sz; }

          if ((k.until -= dt) < 0) {
            if (k.mode === 'work' && k.s.s === W) { k.mode = 'fetch'; k.until = 8.5; }
            else { k.mode = 'work'; k.carryBox.visible = false; k.until = rnd(7, 14); }
          }
          const tx = k.mode === 'fetch' ? a.depot.position.x + 0.32 : sx;
          const tz = k.mode === 'fetch' ? a.depot.position.z + 0.65 : sz;
          let dx = tx - k.x, dz = tz - k.z;
          const dist = Math.hypot(dx, dz);

          resetBotPose(k, t + k.ph * 5);
          const inOops = now - k.oops < 1050 && dt;

          if (dist > 0.15 && dt && !inOops) {
            const rCenter = Math.hypot(k.x, k.z - 0.35);
            if (rCenter < 1.95) {
              const side = Math.sign(k.x * dz - (k.z - 0.35) * dx) || 1;
              dx += (k.x / rCenter) * 1.6 - ((k.z - 0.35) / rCenter) * side * 1.15;
              dz += ((k.z - 0.35) / rCenter) * 1.6 + (k.x / rCenter) * side * 1.15;
            }
            const len = Math.hypot(dx, dz);
            const step = Math.min(dist, dt * (dist > 2.2 ? 3.1 : 2.2));
            k.x += (dx / len) * step; k.z += (dz / len) * step;
            k.hd = turnAngle(k.hd, Math.atan2(dx, dz), 0.22);
            animateWalk(k, t + k.ph, 14);
          } else if (k.mode === 'fetch') {
            k.mode = 'work'; k.carryBox.visible = true; k.until = rnd(7, 14); k.carrying = true;
          } else {
            if (k.carrying) { k.carrying = false; k.carryBox.visible = false; c.g.getWorldPosition(wp); wp.y += 1.1; emitSparks(wp, 5, k.s.col); }
            k.hd = turnAngle(k.hd, Math.atan2(cx - k.x, cz - k.z), dt ? 0.22 : 1);
            if (k.s.s !== W) { // finished: a rest, not pretend work
              k.body.position.y += Math.abs(Math.sin(t * 1.6 + k.ph * 6)) * 0.07; k.head.rotation.z = Math.sin(t * 0.9 + k.ph * 6) * 0.14; k.arms[0].rotation.z = -0.5;
            } else if (!inOops) animateToolWork(k, t, now);
          }

          const isSubPicked = selSub && selSub.id === k.s.id;
          k.g.position.set(k.x, 0.28, k.z);
          k.g.rotation.y = k.hd;
          k.g.scale.setScalar(0.37 * unitScale * (isSubPicked ? 1.25 : 1));
          if (k.carryBox.visible) k.arms[0].rotation.x = -1.4;
          if (inOops) { const op = (now - k.oops) / 1050; k.body.position.y += Math.abs(Math.sin(op * PI * 4)) * 0.55; k.arms[1].rotation.set(-2.6, 0, Math.sin(t * 38) * 0.32); }
          const pk = dt ? Math.min(1, (now - k.poke) / 850) : 1;
          if (k.poke && pk < 1) { k.body.position.y += Math.sin(pk * PI) * 1.35; k.body.rotation.y = pk * PI * 2; }
        });
      });

      // 3. Big Bot Animations
      const b = a.big, st = a.st || Q;
      const r = a.reactAt && dt ? Math.min(1, (now - a.reactAt) / 1600) : 1;
      const reacting = r < 1, arc = Math.sin(r * PI);
      const [armL, armR] = b.arms;
      const watchCart = a.carts.length ? a.carts[Math.floor(t / 4) % a.carts.length] : null;

      resetBotPose(b, t + idx);
      if (watchCart) b.head.rotation.y = Math.max(-0.68, Math.min(0.68, Math.atan2(watchCart.x, watchCart.z + 1.0) * 0.55));

      a.holoDesk.visible = st === W; a.thinkRig.visible = st === W;
      if (st === W) {
        armL.rotation.x = -1.12 + Math.sin(t * 15) * 0.28; armR.rotation.x = -1.12 - Math.sin(t * 15) * 0.28;
        b.head.rotation.x = 0.14 + Math.sin(t * 7) * 0.04; b.body.position.y += Math.abs(Math.sin(t * 7.5)) * 0.05;
        a.keySparks.forEach((sp, k) => { sp.position.y = 0.12 + ((t * 3.6 + k * 0.33) % 0.52); sp.rotation.y = t * 5; });
        a.thinkDots.forEach((dot, k) => { dot.scale.setScalar(0.78 + Math.sin(t * 5 - k * 0.9) * 0.28); });
        a.thinkGear.rotation.z = t * 2.2; a.thinkGear.rotation.y = Math.sin(t * 1.5) * 0.4;
      }

      a.ringRig.visible = st === N;
      if (st === N) {
        if (b.ant) b.ant.rotation.z = Math.sin(t * 38) * 0.22;
        b.bulb.material.emissiveIntensity = reducedMotion.matches || Math.sin(t * 10) > -0.2 ? 1.45 : 0.2;
        a.bellBadge.rotation.z = Math.sin(t * 32) * 0.38; a.bellBadge.position.y = -0.1 + Math.abs(Math.sin(t * 6)) * 0.22;
        a.ringWaves.forEach((rw, wIx) => { const prog = (t * 1.35 + wIx * 0.5) % 1; rw.scale.setScalar(1 + prog * 4.0); rw.material.opacity = (1 - prog) * 0.78; });
        armR.rotation.z = 2.72 + Math.sin(t * 7) * 0.26;
        if (!b.fly) b.body.position.y += Math.abs(Math.sin(t * 4.5)) * 0.15;
        b.head.rotation.z = Math.sin(t * 3.5) * 0.11;
      } else b.bulb.material.emissiveIntensity = st === W ? 0.45 : 0.12;

      if (a.prop && idx === 0) { a.prop.position.set(0, -0.1, 0.35); a.prop.rotation.set(st === W ? 0.85 : 0, 0, 0); }
      if (idx === 1) { a.prop.visible = reacting; a.wave.material.opacity = 0; }
      if (a.reactAt && a.reactAt !== a.lastSaidAt) { a.lastSaidAt = a.reactAt; say(b.g, pickNoRepeat(a.id, a.gags).replace('{p}', a.carts[0] ? a.carts[0].pname : 'this island'), 4.9, 3200); }

      if (reacting) {
        a.zone.position.y -= Math.sin(r * PI * 2) * 0.15 * (1 - r);
        if (idx === 0) {
          b.body.position.y += Math.abs(Math.sin(r * PI * 2)) * 0.82;
          armL.rotation.set(0, 0, -2.5 * arc); armR.rotation.set(0, 0, 2.5 * arc + Math.sin(r * 28) * 0.3 * arc);
          a.prop.position.y = -0.1 - arc * 2.7; a.prop.rotation.x = r * PI * 6;
        }
        if (idx === 1) {
          b.head.rotation.y = r * PI * 2;
          const swing = r < 0.45 ? (-2.8 * r) / 0.45 : Math.min(-0.75, -2.8 + (2.05 * (r - 0.45)) / 0.12);
          armR.rotation.set(swing, 0, 0);
          if (r > 0.56) {
            const q = (r - 0.56) / 0.44;
            a.wave.scale.setScalar(1.5 + q * 3.5); a.wave.material.opacity = (1 - q) * 0.85;
            a.carts.forEach(c => { c.g.position.y += Math.sin(q * PI) * 0.55 * (1 - q); });
            if (!a.slammed) { a.slammed = true; armR.hand.getWorldPosition(wp); emitSparks(wp, 16, '#5eead4', 1.5); }
          }
        }
        if (idx === 2) {
          const ang = -r * PI * 2, pivotY = 1.85;
          b.body.rotation.x = ang;
          b.body.position.y = 0.45 + arc * 1.55 + pivotY * (1 - Math.cos(ang));
          b.body.position.z = -pivotY * Math.sin(ang);
          b.ring.rotation.x = 1.35 + Math.sin(r * PI * 8) * 0.65;
          b.ring.scale.setScalar(1 + arc * 0.22);
        }
      } else a.slammed = false;

      if (activeStray) {
        a.lasso.visible = true; a.lassoRing.visible = true;
        const arr = a.lasso.geometry.attributes.position.array;
        arr[0] = 0; arr[1] = 2.4; arr[2] = 0.7;
        arr[3] = activeStray.x; arr[4] = 0.95; arr[5] = activeStray.z;
        a.lasso.geometry.attributes.position.needsUpdate = true;
        a.lassoRing.position.set(activeStray.x, 0.82, activeStray.z);
        a.lassoRing.scale.setScalar(unitScale * (0.95 + Math.sin(t * 24) * 0.08));
        b.head.rotation.y = Math.atan2(activeStray.x, activeStray.z - 0.35);
        armR.rotation.set(-1.35 + Math.sin(t * 22) * 0.22, 0, -Math.sign(activeStray.x) * 0.45);
      } else { a.lasso.visible = false; a.lassoRing.visible = false; }

      const blink = reacting ? 0.45 : (dt && (t + idx * 1.3) % 4 < 0.11 ? 0.1 : 1);
      b.eyes.forEach(e => { e.scale.y = 1.35 * blink; });

      a.drones.forEach((d, n) => {
        const q = t * 0.55 + n * PI;
        d.position.set(Math.cos(q) * rx * 0.78, 6.2 + Math.sin(t * 2.2 + n) * 0.18, Math.sin(q) * rz * 0.7);
        d.rotation.y = -q; d.rotor.rotation.y = t * 24;
      });

      placeLabel($('tag-' + a.id), a.big.g, idx === 1 ? 4.85 : 4.6, !selAgent);
    });

    sparks.forEach(s => {
      if (s.life > 0) { s.life -= dt; s.v.y -= 9.2 * dt; s.o.position.addScaledVector(s.v, dt); s.o.rotation.x += 0.25; s.o.visible = s.life > 0; }
    });
    for (let i = activeBubbles.length - 1; i >= 0; i--) {
      const b = activeBubbles[i];
      if (now > b.end) { b.el.remove(); activeBubbles.splice(i, 1); }
      else placeLabel(b.el, b.obj, b.y, true);
    }
    renderer.render(sc, cam);
  }
  requestAnimationFrame(frame);
  window.agentBots = { renderer, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, ratio }) };
}

updateTopSummary();
renderPanel();
try { start3D(); } catch (err) { console.error(err); $('funBtn').disabled = true; setPlainMode(true); }

// ==================== Live data from this computer ====================
const hash = t => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const TOOL_NAMES = Object.keys(DOING);
const shape = {}; // what the 3D scene was last built from

function toPage(p) {
  PCOL[p.name] = PCOL[p.name] || PALETTE[hash(p.name) % PALETTE.length];
  return {
    n: p.name, path: p.path, branch: p.branch,
    jobs: p.jobs.map(j => ({
      id: j.id, t: j.title, s: j.status, model: j.model, updated: j.updated, h: hoursAgo(j.updated),
      ask: j.ask, last: j.last, step: j.step, f: j.files, auto: j.auto,
      subs: j.subs.map(s => ({
        id: s.id, n: s.name, role: s.role, model: s.model, s: s.status, brief: s.brief, last: s.last,
        updated: s.updated, h: hoursAgo(s.updated), tool: TOOL_NAMES[hash(s.id) % TOOL_NAMES.length], col: SUB_COLS[hash(s.id + 'c') % SUB_COLS.length]
      }))
    }))
  };
}
const noChats = a => a.found ? 'No chats found.' : `${esc(a.name)} was not found on this computer. Its chats will appear here once you use it.`;
const hoursAgo = at => Math.max(0, (Date.now() - at) / 3600000);
/** Two folders can share a name; the page tells projects apart by name. */
function uniqueNames(list) {
  const seen = {};
  return list.map(p => { const k = (seen[p.name] = (seen[p.name] || 0) + 1); return k > 1 ? { ...p, name: `${p.name} (${k})` } : p; });
}

function applyLive(data) {
  const picked = { job: selJob && selJob.id, sub: selSub && selSub.id };
  folders = data.folders; loaded = true;
  AGENTS.forEach(a => {
    const live = data.agents.find(x => x.id === a.id);
    if (!live) return;
    a.projects = uniqueNames(live.projects).map(toPage); a.scheduled = live.scheduled; a.problem = live.problem; a.found = live.found;
  });
  updateTopSummary();
  AGENTS.forEach(rebuildIfChanged);
  if (selAgent) {
    const jobs = agentJobs(selAgent);
    selJob = jobs.find(j => j.id === picked.job) || bestJob(jobs);
    selSub = (selJob && selJob.subs.find(s => s.id === picked.sub)) || null;
    if (!visProjects(selAgent).some(p => p.n === selProjName)) selProjName = (visProjects(selAgent).find(p => p.vJobs.includes(selJob)) || {}).n || null;
  }
  redraw();
  followLaunch(data.launches);
}
function rebuildIfChanged(a) {
  const sig = JSON.stringify([showAuto, a.scheduled.length, visProjects(a).slice(0, 5).map(p => [p.n, p.vJobs.slice(0, 3).map(j => j.s), p.vJobs.flatMap(j => j.subs.map(s => s.id + s.s))])]);
  if (shape[a.id] === sig) return relink(a);
  shape[a.id] = sig;
  rebuildAgent3D(a);
}
/** Same rovers and helpers as before: point them at the fresh data. */
function relink(a) {
  (a.carts || []).forEach(c => {
    const p = visProjects(a).find(x => x.n === c.pname);
    if (!p) return;
    c.p = p; c.st = projState(p);
    const top = bestJob(p.vJobs);
    c.body.traverse(o => { const was = o.userData.j; o.userData = { a, pname: p.n, j: (was && p.vJobs.find(j => j.id === was.id)) || top }; });
    c.minis.forEach(k => p.vJobs.forEach(j => { const s = j.subs.find(x => x.id === k.s.id); if (s) { k.s = s; k.j = j; k.g.traverse(o => { o.userData = { a, pname: p.n, j, k, sub: s }; }); } }));
  });
}
/** Refresh the text, unless someone is typing or selecting in it. */
function redraw() {
  if (showForm || (getSelection() && String(getSelection()))) return;
  const y = $('pop').scrollTop, y2 = $('plain').scrollTop, focus = document.activeElement && document.activeElement.dataset ? { ...document.activeElement.dataset } : null;
  $('pop').style.scrollBehavior = 'auto';
  renderPanel();
  $('pop').scrollTop = y; $('plain').scrollTop = y2; $('pop').style.scrollBehavior = '';
  if (focus && Object.keys(focus).length && document.activeElement === document.body) {
    const same = [...document.querySelectorAll('#pop button, #list button')].find(b => JSON.stringify({ ...b.dataset }) === JSON.stringify(focus));
    if (same) same.focus({ preventScroll: true });
  }
}

async function follow() {
  let v = 0, lost = false;
  const pill = document.querySelector('.zero-pill');
  for (;;) {
    try {
      const r = await fetch('/api/agents?v=' + v, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      if (lost) { lost = false; pill.textContent = 'Live · 0 tokens'; }
      if (r.status === 200) { const m = await r.json(); v = m.v; applyLive(m.data); }
    } catch (err) {
      console.warn('live data', err);
      v = 0; lost = true; pill.textContent = 'Not connected';
      await new Promise(done => setTimeout(done, 3000));
    }
  }
}
setInterval(() => { AGENTS.forEach(a => a.projects.forEach(p => p.jobs.forEach(j => { j.h = hoursAgo(j.updated); j.subs.forEach(s => { s.h = hoursAgo(s.updated); }); }))); redraw(); }, 60000);
try {
  if (localStorage.getItem('theme') === 'light') $('themeBtn').click();
  setBar(localStorage.getItem('bar') !== '0');
} catch { measureBar(); }
follow();
}
