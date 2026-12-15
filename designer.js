import { defaults, recipe } from './recipe.js';

const $ = (q) => document.querySelector(q);
export function designer(look, catalog, sync, download) {
  const controls = $('#studio');
  const panel = $('#design');
  const note = $('#design-info');
  const file = $('#project');
  function status(text) {
    note.textContent = text;
  }
  function changed() {
    status('Проект сохраняется в лаборатории. Игровое сохранение не меняется.');
    sync();
  }
  const fields = new Map();
  function add(name, title, values) {
    const label = document.createElement('label');
    label.textContent = title;
    const control = document.createElement('select');
    control.id = 'design-' + name;
    for (const [key, text] of Object.entries(values)) control.add(new Option(text, key));
    control.onchange = () => {
      const v = control.value;
      look.design[name] =
        typeof defaults[name] === 'number'
          ? Number(v)
          : typeof defaults[name] === 'boolean'
            ? v === 'true'
            : v;
      changed();
    };
    fields.set(name, control);
    label.append(control);
    controls.append(label);
  }
  const toggle = { true: 'Вкл.', false: 'Выкл.' };
  add('jaw', 'Челюсть', { '-2': 'Узкая', '-1': 'Чуть уже', 0: 'Исходная', 1: 'Чуть шире', 2: 'Широкая' });
  add('build', 'Торс', { '-2': 'Сухой', '-1': 'Стройный', 0: 'Исходный', 1: 'Крепкий', 2: 'Мощный' });
  add('age', 'Возраст', Object.fromEntries(Array.from({ length: 44 }, (_, i) => [i + 22, i + 22])));
  add('complexion', 'Кожа', { neutral: 'Исходный тон', bronze: 'Загар', pale: 'Светлая' });
  add('hair', 'Волосы', { native: 'Исходные', short: 'Короткие', shaved: 'Сбриты' });
  add('scar', 'Шрам', toggle);
  add('implant', 'Глазной модуль', toggle);
  add('stance', 'Поза', { Stand: 'Ожидание', Guard: 'Стойка' });
  add(
    'enemy',
    'Основа',
    Object.fromEntries(Object.entries(catalog.enemies).map(([id, f]) => [id, f.label || id])),
  );
  add('form', 'Форма', { mutant: 'Гуманоидный мутант', demon: 'Демонический гуманоид' });
  add('spines', 'Наросты', toggle);
  add('tendrils', 'Отростки', toggle);
  const target = $('#subject');
  target.onchange = () => {
    $('#region').value = $('#pattern').value = '';
    $('#fitting').value = 'after';
    $('[data-view=full]').click();
    changed();
  };
  $('#save-project').onclick = () => {
    const data = recipe(look, catalog);
    download('astra-' + look.sex + '-' + look.design.enemy, data);
    status('Экспортирован проект v1. Для открытия нужен тот же каталог ресурсов.');
  };
  $('#import-project').onclick = () => file.click();
  file.onchange = async () => {
    try {
      const [item] = file.files;
      if (!item) return;
      if (item.size > 32768) throw Error('Максимальный размер проекта 32 КБ.');
      const data = recipe(JSON.parse(await item.text()), catalog);
      Object.assign(look, data);
      target.value = 'hero';
      target.onchange();
      status('Проект v1 загружен.');
    } catch (error) {
      status('Импорт отклонён. ' + error.message);
    } finally {
      file.value = '';
    }
  };
  $('#defaults').onclick = () => {
    look.design = { ...defaults };
    target.value = 'hero';
    target.onchange();
  };
  panel.ontoggle = () => {
    if (panel.open) status('Параметры обоих участников сохраняются для боевой лаборатории.');
  };
  return () => {
    const enemy = target.value === 'foe';
    const adjusted = look.design.build || look.design.jaw;
    for (const [name, field] of fields) {
      const isFoe = ['enemy', 'form', 'spines', 'tendrils'].includes(name);
      field.parentNode.hidden = isFoe !== enemy;
      field.disabled = isFoe && name !== 'enemy' && look.design.enemy !== 'sentinel';
      field.value = String(look.design[name]);
    }
    fields.get('hair').querySelector('[value=short]').disabled = look.sex === 'female';
    for (const q of ['.foundation', '.switch', '#slots', '.gear>.row']) $(q).hidden = enemy;
    for (const q of ['#region', '#pattern', '#fitting']) $(q).disabled = enemy || !!adjusted;
    if (adjusted || enemy) {
      $('#region').value = $('#pattern').value = '';
      $('#fitting').value = 'after';
      $('#export-pattern').hidden = true;
      $('#measurements').textContent = 'Лекала и замеры доступны только на эталонной фигуре.';
    }
    $('h1').textContent = enemy ? 'Противник' : 'Снаряжение';
  };
}
