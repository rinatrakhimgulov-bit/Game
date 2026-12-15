# ИСКАЖЕНИЕ · B21.5.9 R12 · Astra DEV

**[Мастерская персонажей S5.3](../docs/CHARACTER_STUDIO_S5_3.md)** · [Открыть в браузере](https://raw.githack.com/rinatrakhimgulov-bit/Game/astra-studio-acc12d55a34bdf7e9ae1250cb27c7a927e8c8171/concept.html) · [Скачать проверенные GLB и листы](https://github.com/rinatrakhimgulov-bit/Game/archive/refs/tags/astra-s53-models-acc12d5.zip)

**[Актуальные сборки R12 DEV, игра и обе лаборатории](https://github.com/rinatrakhimgulov-bit/Game/releases)** · [Ветка исходников](https://github.com/rinatrakhimgulov-bit/Game/tree/astra/r12-mobile-graphics)

Для первого просмотра откройте **Примерочную → Полевой комплект → Испытать в бою**. Поверните героя пальцем, посмотрите лицо, хват и спину. На арене проведите по экрану вверх, по горизонтали или вниз. После ответа противника доступен повтор ×0,3. В лаборатории можно пользоваться и кнопками. Вернитесь в примерочную, снимите броню или весь комплект и повторите переход. Остаются трикотажная майка и шорты. Футболка, брюки и ботинки переключаются отдельно. Снимите тяжёлую обувь, чтобы снова управлять базовыми ботинками.

В игре меняйте экипировку через штатный профиль. Убежище, профиль и бой с Искажённым получают одну конфигурацию. Кнопка «Из игры» читает её в лабораторию на том же домене. Обратной записи в сохранение нет. Награды за лабораторный бой не выдаются.

[Конструктор и JSON](../docs/astra/designer/README.md) · [Проверка поз](../docs/astra/motion/README.md) · [Подгонка](../docs/astra/fit/README.md)

## Чистая сборка

Выполните из корня ветки `astra/r12-mobile-graphics`. Нужны Node.js 22, npm и Python 3.11+. Восстановление исходника проверяет данные владельца. Сборка использует разложенную на файлы версию из `astra/r12`.

```bash
python3 restore_r12.py
cd astra
npm ci
npm test
npm run build
python3 -m http.server 8080 --directory dist --bind 127.0.0.1
```

- [Игра](http://127.0.0.1:8080/index.html), [примерочная](http://127.0.0.1:8080/character.html), [бой](http://127.0.0.1:8080/battle.html).
- Выкладывайте всё содержимое `dist/` с сохранением путей. Прямое открытие HTML через `file://` мешает загрузке GLB и модулей. Для iPhone используйте HTTPS. Нужен WebGL 2.
- Для коллег есть три ссылки в описании каждого выпуска R12 DEV на GitHub. Браузерное хранилище привязано к домену. Для проверки одного комплекта используйте страницы одной сборки.

## Проверки

`npm test` проверяет активы, движения, варианты гардероба и установленный пакет salvage. Отдельно можно проверить готовый клиент в Chromium с эмуляцией сенсорного ввода. Из каталога `astra` после сборки выполните следующие команды.

```bash
python3 -m venv /tmp/astra-browser
/tmp/astra-browser/bin/python -m pip install playwright
/tmp/astra-browser/bin/python -m playwright install chromium
/tmp/astra-browser/bin/python smoke.py
/tmp/astra-browser/bin/python smoke_labs.py
```

Сценарии запускают временный сервер и чистый браузерный профиль. Если в PATH есть `chromium`, используется он. Кадры лежат в `checks/`. Автотесты браузера не входят в обязательные шаги Actions. Проверка на физическом телефоне остаётся отдельной задачей.

## Файлы команды

- [Состояние и передача разработки](../AI_HANDOVER.md)
- [Требования к графике](../ASSET_GUIDE.md)
- [Пакеты, импорт и выпуск](../CONTENT_PIPELINE.md)
- [Рендеринг и нагрузка](../RENDERING_NOTES.md)
- [Источники и права](tools/credits/README.md)

## Проверка миграции

Из каталога astra после обычной сборки выполните `node tools/migration.mjs --check ../docs/astra/migration/inventory.json` и `python3 tools/check_migration.py`. [Результаты и работа с пакетными заданиями](../docs/astra/migration/README.md).
