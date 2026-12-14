// Optional lab UI. Loading the game or ordinary fitting does not fetch pose reports.
const $ = (selector) => document.querySelector(selector);
const roles = {
  Stand: 'Ожидание',
  Guard: 'Стойка',
  Walk: 'Шаг',
  Advance: 'Сближение',
  High: 'Верхний удар',
  Mid: 'Средний удар',
  Low: 'Нижний удар',
  Block: 'Блок',
  Evade: 'Уклонение',
  Recoil: 'Получение урона',
  Use: 'Предмет',
  Down: 'Падение',
  Win: 'Победа',
};
const cycleMs = { Stand: 3180, Guard: 3180, Walk: 1270, Advance: 1020, Down: 1700 };

export function motionPanel(inspection) {
  const motion = $('#motion'),
    timeline = $('#timeline'),
    marked = $('#marked');
  const label = $('#motion-info'),
    keyframe = $('#keyframe');
  let sequence,
    phase = 0,
    selected = null,
    report,
    loading,
    actor,
    active,
    lastKey;
  function refresh() {
    selected = motion.value;
    sequence = report?.[actor?.id]?.clips[selected];
    phase = 0;
    timeline.value = 0;
    keyframe.replaceChildren();
    for (const [index, entry] of (sequence || []).entries())
      keyframe.add(new Option('Кадр ' + (index + 1) + ' · ' + Math.round(entry.phase * 100) + '%', index));
    const valid = !!sequence && !actor.coverage && !actor.reshaped;
    if (!valid) marked.checked = false;
    marked.disabled = !valid;
    keyframe.disabled = !marked.checked;
    timeline.disabled = !selected || marked.checked;
    lastKey = null;
    inspection.clip = selected;
    inspection.contacts = null;
    inspect();
  }

  function inspect() {
    if (!marked.checked || !sequence) {
      inspection.contacts = null;
      label.textContent =
        actor?.reshaped || actor?.enemy
          ? 'Для этой формы нет измерений. Выберите эталонную фигуру.'
          : actor?.coverage
            ? 'Диагностика доступна для новой посадки.'
            : selected
              ? sequence
                ? 'Остановите движение или включите проверку по ключевым кадрам.'
                : 'Для этого клипа нет карты контактов.'
              : '';
      return;
    }
    const sample = sequence[Number(keyframe.value)];
    if (!sample || lastKey === sample) return;
    lastKey = sample;
    phase = sample.phase;
    timeline.value = phase * 1000;
    const visible = new Set(actor.parts);
    const marks = [];
    let count = 0,
      pairs = 0;
    for (const [part, runs] of Object.entries(sample.body)) {
      if (!visible.has(part)) continue;
      count += runs.split(',').reduce((n, r) => n + Number(r.split(':')[1]), 0);
      marks.push({ part, runs, color: 0xff3854 });
    }
    for (const [key, ranges] of Object.entries(sample.pairs)) {
      const [a, b] = key.split('/');
      if (!visible.has(a) || !visible.has(b)) continue;
      pairs++;
      marks.push(
        { part: a, runs: ranges[0], color: 0xffba39 },
        { part: b, runs: ranges[1], color: 0xffba39 },
      );
    }
    inspection.contacts = marks;
    const supported = actor.parts.filter((p) => report[actor.id].pieces.includes(p));
    label.textContent =
      'Измерено деталей · ' +
      supported.length +
      '. Красный · ' +
      count +
      ' граней пересекают тело. Янтарный · пар слоёв в контакте ' +
      pairs +
      '. ' +
      (sample.digits ? 'До оси хвата · ' + sample.digits.join(' / ') + ' мм. ' : '') +
      'Проверены полное тело и выбранные пары полевого комплекта. Контакт может быть скрыт одеждой.';
  }

  async function load() {
    if (!report) {
      loading ??= fetch('assets/equipment/motion_report.json').then((r) => {
        if (!r.ok) throw Error('Missing motion report');
        return r.json();
      });
      try {
        report = await loading;
      } catch {
        loading = null;
        label.textContent = 'Карта контактов недоступна.';
        return;
      }
    }
    refresh();
  }
  motion.onchange = () => {
    refresh();
    if (selected) load();
  };
  keyframe.onchange = inspect;
  marked.onchange = () => {
    keyframe.disabled = !marked.checked;
    timeline.disabled = marked.checked;
    lastKey = null;
    inspect();
  };
  timeline.oninput = () => {
    phase = Number(timeline.value) / 1000;
    if ($('#pause').getAttribute('aria-pressed') !== 'true') $('#pause').click();
  };
  return {
    mount(set, clips) {
      const changed = actor?.spec !== set.spec || active !== set.style;
      actor = set;
      active = set.style;
      if (changed) {
        const previous = motion.value.replace(/Blade$/, '');
        motion.replaceChildren(new Option('Свободный просмотр', ''));
        for (const name of clips) {
          // Match the current hand pose to the selected loadout.
          const role = name.replace(/Blade$/, '');
          if (active ? !name.endsWith(active) : name.endsWith('Blade')) continue;
          motion.add(new Option(roles[role] || name, name));
          if (previous === role) motion.value = name;
        }
      }
      refresh();
    },
    close() {
      motion.value = '';
      refresh();
    },
    step(elapsed) {
      if (!selected) return;
      if (!marked.checked && elapsed) {
        phase = (phase + (elapsed * (actor?.spec.anatomy?.pace ?? 1)) / (cycleMs[selected.replace(/Blade$/, '')] || 1700)) % 1;
        timeline.value = phase * 1000;
      }
      inspection.phase = phase;
    },
  };
}
