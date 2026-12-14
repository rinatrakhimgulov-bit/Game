import { defaults, recipe, assemble } from './recipe.js';
import { artist } from './sculpt.js';
const { designer } = document.body.dataset.lab === 'battle' ? {} : await import('./designer.js');
const { prepare, catalog, wardrobe } = window.Astra.lab;
const { combat: C, economy: E, enemyai: AI, art } = window.LabR12;
const $ = (q) => document.querySelector(q);
const host = $('#stage');
const battle = document.body.dataset.lab === 'battle';
const key = 'iskazhenie.astra.wardrobe.v2';
const initial = {
  armor: 'tacticalArmor',
  weapon: 'arcBlade',
  legs: 'survivor_legs',
  hands: 'survivor_hands',
  feet: 'survivor_feet',
  backpack: 'p01_cape',
};
const views = {
  full: { span: 2.41, width: 1.55 },
  face: { span: 0.72, width: 0.49, bone: 'head' },
  hand: { span: 0.91, width: 0.77, bone: 'hand_r' },
  back: { span: 2.39, width: 1.55 },
};
const inspection = { yaw: 0.25, ...views.full };
const motions = battle ? null : (await import('./motions.js')).motionPanel(inspection);
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
const saved = read(key);
function restore() {
  try {
    if (saved) return recipe({ version: 1, layers: {}, design: {}, ...saved }, catalog);
  } catch {}
  return recipe({ version: 1, sex: 'male', equipment: { ...initial }, layers: {}, design: {} }, catalog);
}
const look = restore();
// An explicit test URL overrides the lab preset only, never the R12 profile.
const candidate = new URLSearchParams(location.search).get('creature') || document.body.dataset.creature;
if (Object.hasOwn(catalog.enemies, candidate) && catalog.enemies[candidate].rig === 'creature_v2') {
  look.design.enemy = candidate;
  if (!battle) $('#subject').value = 'foe';
}
function enemyView() {
  return !battle && $('#subject').value === 'foe';
}
let request,
  stage,
  paused = false,
  clock = 0,
  previous = 0,
  locationId = 'clinic';
function fail(e) {
  console.error(e);
  $('.loader').hidden = false;
  $('.loader').textContent =
    'Не удалось открыть 3D. Проверьте WebGL 2 и подключение, затем обновите страницу.';
}
function mount(req, canvas) {
  $('.loader').hidden = true;
  canvas.dataset.loadout = req.set.key;
  if (req.foe) canvas.dataset.rival = req.foe.key;
  host.dataset.astra = req.view;
  host.style.setProperty('--location', 'url(' + req.location.map + ')');
  canvas.setAttribute(
    'aria-label',
    battle ? 'Боевая сцена' : req.set.enemy ? req.set.spec.label : 'Выживший',
  );
  host.prepend(canvas);
  motions?.mount(req.set, req.clips);
  if (battle) start();
}
let fitData;
const fitFiles = { male: 'assets/equipment/before_male.glb', female: 'assets/equipment/before_female.glb' };
function compareFit(set) {
  const panel = $('#workbench');
  if (!panel?.open || !fitData) return;
  if (set.reshaped || set.enemy) {
    $('#fit-result').textContent = '';
    return;
  }
  const mode = $('#fitting').value;
  const { body, pairs } = fitData.figures[look.sex][mode];
  const present = Object.keys(body).filter((k) => set.parts.includes(k));
  const counts = present.map((name) => body[name].crossingFaces.length);
  const hits = counts.reduce((sum, n) => sum + n, 0);
  const overlaps = Object.keys(pairs).filter((pair) => pair.split('/').every((k) => present.includes(k)));
  const names = {
    Pants: 'Брюки',
    Boots: 'Ботинки',
    Shirt: 'Футболка',
    Belt: 'Пояс',
    BaseTop: 'Майка',
    BaseShorts: 'Шорты',
  };
  $('#fit-result').textContent = present.length
    ? 'Пересечения с телом в исходной позе · ' +
      hits +
      ' граней. ' +
      present.map((k, i) => names[k] + ' ' + counts[i]).join(' · ') +
      '. Контакты между слоями · ' +
      overlaps.length +
      '.'
    : 'Включите базовую одежду для сравнения.';
  if (mode === 'before' && present.length) {
    set.packs.add(fitFiles[look.sex]);
    set.coverage = set.parts;
    set.parts = set.parts.map((name) => (present.includes(name) ? 'Original' + name : name));
    set.key = set.id + ' ' + set.parts.join(' ') + ' before';
  }
}
function update() {
  const { hero, foe } = assemble(window.Astra.lab, look);
  const set = enemyView() ? foe : hero;
  hero.customize = artist(look.design);
  inspection.stance = set.enemy ? 'Guard' : look.design.stance;
  if (battle) $('#enemy b').textContent = foe.spec.label || foe.id;
  if (!battle) compareFit(set);
  try {
    localStorage.setItem(key, JSON.stringify(look));
  } catch {}
  request = {
    set,
    host,
    view: battle ? 'battle' : 'profile',
    inspection: battle ? null : inspection,
    foe: battle ? foe : null,
    location: catalog.arenas[locationId],
  };
  stage.mount(request).catch(fail);
}

function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function dressing() {
  const regions = {
    head: ['Голова', 'head', 0.69],
    neck: ['Шея', 'neck_01', 0.58],
    torso: ['Торс', 'spine_03', 1.14],
    shoulders: ['Плечи', 'upperarm_r', 0.86],
    forearms: ['Предплечья', 'lowerarm_r', 0.83],
    hands: ['Кисти и пальцы', 'hand_r', 0.74],
    pelvis: ['Таз', 'pelvis', 0.85],
    thighs: ['Бёдра', 'thigh_l', 1.34],
    shins: ['Голени', 'calf_l', 1.22],
    feet: ['Стопы', 'foot_l', 0.74],
  };
  const region = $('#region'),
    pattern = $('#pattern'),
    output = $('#measurements');
  let patterns;
  function showGuide() {
    if (enemyView() || look.design.build || look.design.jaw) {
      output.textContent = 'Лекала и замеры доступны только на эталонной фигуре.';
      inspection.regions = '';
      return;
    }
    const guide = patterns?.[pattern.value];
    const part = regions[region.value];
    inspection.regions = guide?.profiles[look.sex] || (part ? [region.value] : '');
    if (part) Object.assign(inspection, { bone: part[1], span: part[2], width: part[2] * 0.74 });
    else Object.assign(inspection, { bone: null, ...views.full });
    $('#export-pattern').hidden = !guide;
    if (!guide) {
      output.textContent = part
        ? 'Сетка области · ' + part[1]
        : 'Аквамарином выделена поверхность тела под выбранной деталью.';
      return;
    }
    const fit = guide.profiles[look.sex];
    const dims = fit.bounds
      ? fit.bounds[1].map((v, i) => Math.round((v - fit.bounds[0][i]) * 1000)).join(' × ') + ' мм'
      : 'радиус до ' + Math.round(fit.gripRadius * 1000) + ' мм';
    output.textContent = [
      look.sex === 'male' ? 'Муж.' : 'Жен.',
      guide.bones.join(', '),
      dims,
      'зазор ' + Math.round(guide.minGap * 1000) + '–' + Math.round(guide.maxGap * 1000) + ' мм',
    ].join(' · ');
    $('#export-pattern').onclick = () =>
      download(pattern.value + '_' + look.sex, {
        rig: 'mpfb55',
        units: 'm',
        kind: pattern.value,
        sex: look.sex,
        ...guide,
        profiles: { [look.sex]: fit },
      });
  }
  for (const [id, [label]] of Object.entries(regions)) region.add(new Option(label, id));
  region.onchange = () => {
    pattern.value = '';
    showGuide();
  };
  pattern.onchange = () => {
    region.value = '';
    showGuide();
  };
  $('#fitting').onchange = update;
  $('#workbench').ontoggle = async (e) => {
    if (!e.target.open) {
      region.value = pattern.value = '';
      $('#fitting').value = 'after';
      motions.close();
      showGuide();
      update();
      return;
    }
    if (!patterns) {
      try {
        const [data, report] = await Promise.all(
          ['assets/equipment/patterns.json', 'assets/equipment/fit_report.json'].map((url) =>
            fetch(url).then((r) => r.json()),
          ),
        );
        fitData = report;
        patterns = data.patterns;
        for (const [id, guide] of Object.entries(patterns)) pattern.add(new Option(guide.label, id));
      } catch {
        output.textContent = 'Не удалось загрузить лекала.';
        return;
      }
    }
    showGuide();
    update();
  };

  const names = {
    head: 'Голова',
    armor: 'Торс',
    legs: 'Ноги',
    hands: 'Кисти',
    feet: 'Обувь',
    backpack: 'Спина',
    accessory: 'Аксессуар',
    weapon: 'Оружие',
  };
  const labels = {
    tacticalArmor: 'Полевой бронежилет',
    arcBlade: 'Походный тесак',
    field_cleaver: 'Полевой тесак',
    p01_cape: 'Рваный плащ',
    b214_optic: 'Оптика',
    lightArmor: 'Кожаная портупея',
  };
  const renderDesign = designer(look, catalog, sync, download);
  function sync() {
    if (look.sex === 'female' && look.design.hair === 'short') look.design.hair = 'native';
    renderDesign();
    if ($('#workbench').open) showGuide();
    document
      .querySelectorAll('[data-sex]')
      .forEach((n) => n.setAttribute('aria-pressed', look.sex === n.dataset.sex));
    for (const btn of document.querySelectorAll('[data-layer]')) {
      const field = btn.dataset.layer;
      const blocked = field === 'shoes' && !!look.equipment.feet;
      btn.disabled = blocked;
      btn.setAttribute('aria-pressed', !blocked && look.layers[field] !== false);
      btn.onclick = () => {
        look.layers[field] = look.layers[field] === false;
        sync();
      };
    }
    $('#slots').replaceChildren();
    const slots = catalog.wardrobes[catalog.heroes[look.sex].wardrobe];
    for (const [slot, name] of Object.entries(names)) {
      const row = document.createElement('label');
      row.textContent = name;
      const select = document.createElement('select');
      select.name = slot;
      for (const id of Object.keys(slots[slot])) {
        select.add(
          new Option(
            id === 'default' ? 'Снято' : labels[id] || E.GEAR[id]?.name || id,
            id === 'default' ? '' : id,
          ),
        );
      }
      select.value = look.equipment[slot] || '';
      select.onchange = () => {
        look.equipment[slot] = select.value || null;
        sync();
      };
      row.append(select);
      $('#slots').append(row);
    }
    update();
  }
  for (const button of document.querySelectorAll('[data-sex]'))
    button.onclick = () => {
      look.sex = button.dataset.sex;
      sync();
    };
  $('#clear').onclick = () => {
    look.layers = { shirt: false, pants: false, shoes: false };
    look.equipment = {};
    look.design.implant = false;
    sync();
  };
  $('#reset').onclick = () => {
    look.layers = {};
    look.equipment = { ...initial };
    look.design = { ...defaults };
    sync();
  };
  $('#copy').onclick = () => {
    const profile = read('distortion.mvp.profile.v1.b11dev');
    if (!profile?.equipment || !wardrobe(profile)) {
      $('#notice').textContent = 'Нужен игровой профиль с поддерживаемыми вещами.';
      return;
    }
    const equipment = Object.fromEntries(Object.entries(profile.equipment).filter(([, v]) => v));
    Object.assign(look, { layers: {}, design: { ...defaults }, sex: profile.sex, equipment });
    sync();
    $('#notice').textContent = 'Скопировано из игры. Игровое сохранение не изменено.';
  };
  function rotate(v) {
    v = ((v + 540) % 360) - 180;
    inspection.yaw = (v * Math.PI) / 180;
    $('#yaw').value = v;
  }
  for (const btn of document.querySelectorAll('[data-view]'))
    btn.onclick = () => {
      for (const el of document.querySelectorAll('[data-view]'))
        el.setAttribute('aria-pressed', btn === el);
      region.value = pattern.value = '';
      if ($('#workbench').open) showGuide();
      const k = btn.dataset.view;
      Object.assign(inspection, { bone: null }, views[k]);
      rotate(k === 'back' ? 180 : k === 'hand' ? -44 : 15);
    };
  $('#yaw').oninput = (e) => rotate(+e.target.value);
  $('#front').onclick = () => $('[data-view=full]').click();
  $('#pause').onclick = (e) => {
    paused = !paused;
    e.target.textContent = paused ? '▶' : '❚❚';
    e.target.setAttribute('aria-pressed', paused);
    e.target.setAttribute('aria-label', paused ? 'Продолжить движение' : 'Приостановить движение');
  };
  let drag;
  host.onpointerdown = (e) => {
    drag = { x: e.clientX, angle: +$('#yaw').value };
    host.setPointerCapture(e.pointerId);
  };
  host.onpointermove = (e) => {
    if (drag) rotate(drag.angle + (e.clientX - drag.x) * 0.64);
  };
  host.onlostpointercapture = () => (drag = null);
  sync();
}

let state,
  playing,
  last,
  outcome,
  enemyAt,
  canPlay = false;
const now = () => Math.round(performance.now());
function start() {
  const foe = C.enemyById(look.design.enemy) || C.enemyById('sentinel');
  const equipment = Object.fromEntries(
    Object.entries(look.equipment).filter(
      ([slot, id]) => E.ACTIVE_GEAR.includes(id) && E.GEAR[id]?.slot === slot,
    ),
  );
  state = C.startBattle({
    id: 'lab',
    hero: { id: 'outlaw', ...E.equippedStats({ level: 1, equipment }) },
    enemy: foe.stats,
    now: now(),
    turnMs: 12000,
    patterns: C.patternsForEnemy(foe.id),
    enemyPolicy: foe.policy,
    rules: C.labRules,
  });
  last = playing = outcome = null;
  enemyAt = 0;
  $('#damage').textContent = $('#log').textContent = '';
  health();
  controls();
}
function health() {
  for (const side of ['hero', 'enemy']) {
    const f = state.fighters[side];
    $('#' + side + ' strong').textContent = f.hp + ' / ' + f.maxHp;
    $('#' + side + ' i').style.transform = 'scaleX(' + f.hp / f.maxHp + ')';
  }
}
function controls() {
  canPlay = !!state && !state.winner && !playing && state.actor === 'hero' && request.ready;
  host.dataset.ready = String(canPlay);
  $('#turn').textContent = 'Ход ' + state.turn;
  $('#state').textContent = playing?.replay
    ? 'Повтор удара'
    : playing
      ? 'Удар'
      : state.winner
        ? state.winner === 'hero'
          ? 'Победа'
          : 'Поражение'
        : canPlay
          ? 'Твой ход'
          : 'Ход противника';
  $('#replay').disabled = !last || !!playing || (!state.winner && !canPlay);
  document.querySelectorAll('[data-hit]').forEach((btn) => (btn.disabled = !canPlay));
}
function foeId() {
  return C.enemyById(look.design.enemy)?.id || 'sentinel';
}
function command(action) {
  if (playing || state.winner) return;
  const time = now();
  const result = C.applyAction(state, action, time);
  if (!result.ok) return;
  state = result.state;
  const event = result.events[0];
  if (event.kind !== 'timeout') {
    const visual = { ...event, enemyId: foeId() };
    if (event.actor === 'hero') last = visual;
    playing = { event: visual, start: time, m: art.motionTiming(visual) };
  } else $('#log').textContent = 'Ход пропущен';
  enemyAt = time + (playing?.m.total || 0) + (state.actor === 'enemy' ? AI.delay(state) : 0);
  controls();
}
function fight() {
  for (const [id, arena] of Object.entries(catalog.arenas)) $('#location').add(new Option(arena.label, id));
  $('#location').onchange = (e) => {
    locationId = e.target.value;
    canPlay = false;
    update();
  };
  $('#new').onclick = () => {
    if (request.ready) start();
  };
  $('#replay').onclick = () => {
    if (!last || playing) return;
    playing = { event: last, start: now(), m: art.motionTiming(last), replay: true };
    controls();
  };
  function swipe(direction) {
    if (direction && canPlay) command(C.command(state.id, state.turn, 'hero', 'attack', direction));
  }
  document.querySelectorAll('[data-hit]').forEach((b) => (b.onclick = () => swipe(b.dataset.hit)));
  let finger;
  host.onpointerdown = (e) => {
    if (!e.isPrimary || !canPlay) return;
    finger = { x: e.clientX, y: e.clientY, turn: state.turn };
    host.setPointerCapture(e.pointerId);
  };
  host.onpointercancel = () => (finger = null);
  host.onpointerup = (e) => {
    if (state && finger?.turn === state.turn)
      swipe(C.swipeDirection(e.clientX - finger.x, e.clientY - finger.y));
    finger = null;
  };
  update();
}
function step(time) {
  if (!state) return;
  if (playing) {
    const { event, m, start, replay } = playing;
    const elapsed = Math.max(0, time - start) * (replay ? 0.3 : 1);
    const t = art.motionProgress(elapsed, m);
    stage.paint(time, event, t, m.contact);
    if (!playing.sent && t >= m.contact) {
      playing.sent = true;
      health();
      const n = $('#damage');
      n.style.left = event.actor === 'hero' ? '74%' : '26%';
      n.style.top = host.clientWidth > host.clientHeight ? '16%' : '33%';
      n.textContent = event.hit ? '−' + event.damage : 'Промах';
      n.classList.remove('pop');
      void n.offsetWidth;
      n.classList.add('pop');
      $('#log').textContent =
        (event.actor === 'hero' ? 'Герой' : $('#enemy b').textContent) +
        ' · ' +
        n.textContent +
        (event.combo ? ' · комбо' : '');
    }
    if (elapsed >= m.total) {
      if (replay) state.deadline += Math.max(0, now() - start);
      if (state.winner) outcome = { winner: state.winner, start: time };
      playing = null;
      controls();
    }
  } else {
    stage.paint(time, null, 0, 0.5, outcome && { winner: outcome.winner, elapsed: time - outcome.start });
    if (state.winner) return;
    if (time >= state.deadline) command(C.command(state.id, state.turn, state.actor, 'timeout'));
    else if (state.actor === 'enemy' && time >= enemyAt) command(C.chooseEnemyAction(state));
    else if (canPlay) {
      const value = 'Твой ход · ' + Math.ceil((state.deadline - time) / 1000) + ' с';
      if ($('#state').textContent !== value) $('#state').textContent = value;
    }
  }
}
function frame(time) {
  if (request?.ready && !document.hidden && (playing || time - previous > 32)) {
    const elapsed = paused ? 0 : Math.min(100, time - previous);
    clock += elapsed;
    motions?.step(elapsed);
    previous = time;
    if (battle) step(time);
    else stage.paint(clock);
  }
  requestAnimationFrame(frame);
}
try {
  stage = await prepare(() => request, mount, fail);
  if (battle) fight();
  else dressing();
  requestAnimationFrame(frame);
} catch (error) {
  fail(error);
}
