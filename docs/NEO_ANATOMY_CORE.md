# NEO U1 · Anatomy Core

Ветка `neo/anatomy-core` от `astra/engine-unified`, A8.2, `e945a9c`. Инструмент для конструирования и проверки двуногой основы. В игре ничего не устанавливает. Обе тестовые болванки построены из параметров без чтения игровых персонажей. Человеческий каркас здесь предусмотрен только для гуманоида. Самостоятельная анатомия Creature Factory по-прежнему доступна в её собственном конвейере.

## Первая проверка в браузере

В `engine.html` откройте **NEO · Anatomy Core**. Кнопки этапов запускают сборку. После изменения ползунков нажмите **Перестроить**. Для приближения используйте колесо или два пальца. Среднее разрешение подходит для примерки. Контрольные снимки ниже сделаны при 156 ячейках вдоль длинной оси корпуса.

1. В **Каркасе** проверьте наклон позвоночника и линию плеч сбоку. Задайте долю бедра, сгиб локтя и стойку. Видны объёмные ориентиры, включая парные кости предплечий, рёберные дуги, лопатки и фаланги.
2. В **Объёмах** измените ширину таза, глубину груди, толщину конечностей. **Опора** показывает контур обеих стоп и вертикаль из объёмного центра. Негативное значение указывает на выход проекции за край.
3. В **Анатомии** включите **Слои**. Выберите группу в нижнем меню, например грудные. Оранжевые линии соединяют условные точки крепления. Измените объём, смещение брюшка или ширину. Отключите слои, чтобы оценить общую поверхность. Значение объёма 0 исключает группу из расчёта.
4. В **Мутации** настройте позвоночник, руки, ноги, пальцы, когти, челюсть, горб, отростки и разницу сторон. Вернитесь к предыдущему этапу, чтобы сравнить с исходной анатомией. Значения сохранятся, их влияние отключится.
5. Сохраните **JSON** для продолжения работы. **PNG** снимает вид с диагностикой. Браузерный **GLB** сохраняет статические компоненты выбранной стадии без диагностических линий. Нативная команда ниже объединяет кожу и создаёт привязанный GLB.

| Опоры | Массы | Мышечные объёмы |
|---|---|---|
| ![](anatomy-core/skeleton-front.png) | ![](anatomy-core/volume-front.png) | ![](anatomy-core/layers.png) |
| [Изоляция грудных](anatomy-core/pectoral.png) | [Крепления и опора](anatomy-core/guide.png) | [Мобильный размер окна](anatomy-core/mobile.png) |
| ![](anatomy-core/anatomy-front.png) | ![](anatomy-core/anatomy-side.png) | ![](anatomy-core/anatomy-back.png) |
| ![](anatomy-core/mutant-front.png) | ![](anatomy-core/mutant-side.png) | Экспериментальная геометрия |

## Задание следующему ассистенту

Сохраните задание в `factory/examples/core/study.json`. Имена файлов допускают латинские буквы, цифры, дефис и подчёркивание. Пример для изучения плечевого пояса и предплечья

```json
{
  "schema":"neo.anatomy.v1",
  "stage":"mutant",
  "resolution":156,
  "anatomy":{"height":1.85,"shoulder":0.255,"armSpread":0.18},
  "posture":{"clavicleLift":0.005,"elbowFlex":0.29},
  "muscles":{"deltoid":1.08,"forearm":1.15},
  "bias":{"forearm":-0.1},
  "breadth":{"deltoid":1.08},
  "mutations":{"arms":0.19,"spine":0.06,"asymmetry":-0.08,"growths":0}
}
```

Пропущенные поля получают значения по умолчанию. Вариант `mutant` включает весь профиль мутации по умолчанию. Для изолированного изменения обнулите остальные поля `mutations`. Допустимые стадии `skeleton`, `volume`, `anatomy`, `mutant`. Сварка доступна с этапа объёмов. Разрешение 88, 116, 156 или 196. Рост в метрах, +Y вверх, +Z вперёд. Метки L и R соответствуют отрицательному и положительному X модели. Длины и смещения обычно заданы долями номинального роста. Сгиб локтя в радианах. Множители групп 0–1,35. Смещение брюшка от −0,27 до 0,27 меняет полноту вдоль оси от начала к концу. Ширина 0,72–1,35 меняется обратно глубине. Полный каталог с тройками минимум, максимум, значение по умолчанию доступен одной командой

```sh
node --input-type=module -e "import {ranges} from './astra/studio/core/frame.js'; console.log(ranges)"
```

Отправьте задание в рабочую ветку `neo/anatomy-core`. В GitHub Actions откройте **NEO Anatomy Core** для своего коммита. Артефакт **NEO-anatomy-review** содержит `models/study/anatomy.glb`, нормализованный рецепт, карту суставов и мышц в `report.json`, `pose-check.json`, исходный архив и контрольные суммы. В `screens` автоматически снимаются контрольные конфигурации мастерской. Для собственного задания откройте его JSON в браузере и снимите PNG отдельно. Артефакт **NEO-DEV** содержит всю сборку U1. После прохождения проверок ссылка на версию мастерской появляется в Summary. Регистрации в игре нет.

## Локальная сборка

В корне репозитория, Node 22 и Python 3.12. Выходной каталог должен быть новым. При ошибке целостности попробуйте увеличить разрешение и поочерёдно отключить экстремальные деформации. Если меняется объём или число вершин превышает предел формата экспортёра, проверьте допуск упрощения `--tolerance-mm` от 0,1 до 1. По умолчанию 0,38 мм для кожи и 0,16 мм для глаз.

```sh
python3 restore_r12.py
npm ci --prefix astra
npm test --prefix astra
npm run engine --prefix astra
python3 -m pip install numpy==2.3.5 manifold3d==3.5.3 playwright==1.51.0
python3 -m playwright install chromium
node astra/tools/check-core.mjs
python3 factory/anatomy_core.py factory/examples/core/anatomy.json --out /tmp/neo-human
python3 factory/anatomy_core.py factory/examples/core/mutant.json --out /tmp/neo-mutant
node astra/tools/check-core-rig.mjs /tmp/neo-human /tmp/neo-mutant
python3 astra/tools/check_anatomy_core.py /tmp/neo-review
python3 -m http.server 8030 --bind 127.0.0.1 --directory astra/dist-engine
```

Откройте `http://127.0.0.1:8030/studio/anatomy-core.html`. Для встраивания в другие инструменты используйте `astraAuthoring.anatomyCore` из U1. Функции `recipe` и `frame` проверяют контракт и строят иерархию. `buildLayers(frame(cfg))` возвращает опорные поля и мышцы. `createGenerator()` даёт повторно используемый генератор, который кеширует последние локальные модули головы, кистей и стоп. В UI расчёт запускается в Worker. `generate(cfg)` выдаёт модульную сетку, ориентиры, измерения и предупреждения.

## Как проверять результат

- Каркас задаёт оси и пропорции. `core/body.js` строит вытянутые ориентированные объёмы между привязками. Поля объединяются локально на единой сетке с извлечением поверхности через A2. Голова, кисти и стопы проходят через модули A3–A5. Названия и параметры групп находятся в `core/frame.js`. Для новой группы добавьте имя, название в UI и вызовы `add` с точками от костных ориентиров. Точки задаются в метрах, поперечные размеры в долях роста. Обновите тесты.
- Оценка баланса использует интеграл по треугольникам, равномерную плотность и выпуклую оболочку точек стоп в нижних 5 мм. На стыках модулей есть двойной учёт объёма. Динамика и реальное распределение массы не моделируются.
- A6 и Manifold3D объединяют шесть модулей кожи. Глаза остаются отдельными. Далее применяется упрощение, веса по расстоянию до сегментов скелета, сглаживание по рёбрам и экспорт четырёх влияний существующим GLB-писателем. Упрощение проверяется на целостность и изменение объёма менее 5%. Открытые или отделённые поверхности останавливают сборку. Проверки зазоров эвристические. Нежелательные слияния руки с торсом или пальцев и самопересечения требуют визуальной проверки.
- Это промежуточный манекен. Суставные и мышечные ориентиры приближённые. Привязка экспериментальная, без готовых клипов, мимики и корректирующих форм. 63 узла включают концы цепей и ориентиры. Совместимость с mpfb55 или другими библиотеками движений не предполагается. До использования в игре нужны ручная оценка формы и деформаций и отдельная приёмка.

| Пример при 156 | Треугольники GLB с глазами | Байт | Изменение объёма кожи | Проверки |
|---|---:|---:|---:|---|
| Гуманоид | 73 966 | 2 083 684 | 0,097% | [Сетка](anatomy-core/anatomy.json) · [Повороты](anatomy-core/anatomy-poses.json) |
| Мутация | 81 466 | 2 293 728 | 0,100% | [Сетка](anatomy-core/mutant.json) · [Повороты](anatomy-core/mutant-poses.json) |

Снимки сделаны в Chromium через WebGL на модульной сборке до упрощения. GLB после сварки повторно читаются Three.js. Проверяются нейтральное положение, веса, смещение вершин при вращении локтя, колена, пальца и грудного отдела, отсутствие значимого смещения противоположной стороны для конечностей. Тест не оценивает художественный реализм. Проверки на физических iOS и Android не проводились.

## Интеграция в NEO U1

Исходный коммит `04e677dee0f3813ee8435d6a8b8ec987654332f6` ветки `neo/anatomy-core` принят без изменения анатомических алгоритмов. Основная ветка дальнейшей разработки — `astra/engine-unified`; исходная ветка сохранена как контрольная точка. В обязательную диагностику U1 включены CPU-проверка Anatomy Core, браузерный тест и нативная сборка всех JSON-примеров с проверкой GLB/весов/четырёх движений. Исходная проверка `NEO Anatomy Core` (run 49718658634) завершилась успешно. Полная совмещённая диагностика выполняется отдельно. Ни визуальная приёмка, ни совместимость с игровыми клипами не подтверждены.

## NEO Sculpt — локальные корректировки поверхности
В Anatomy Core (этапы Анатомия и Мутация) включите «Режим кисти»; выберите поднятие, углубление, выравнивание или стягивание. Касание добавляет локальную метрическую операцию; симметрия опциональна. Операции сохранены в `sculpt` JSON, воспроизводятся в Worker и нативном экспорте до сварки A6. Отмена/очистка, максимум 48 операций. При отказе кисть откатывается. Единое гладкое поле деформирует пересекающиеся компоненты одинаково; контроль неподвижности суставов (0.25 мм), глаз, пола, граней, связности, объёма. Это не готовая ZBrush-замена: нет динамической ретопологии, непрерывных штрихов, полного теста самопересечений, коррекции анимационных форм. Мышечные и лицевые ориентиры прежние. Регрессия сохраняет рецепт и проверяет сварку/привязку после скульптинга.

## NEO Stylized Sculpt
Утверждён курс мрачной полуреалистичной стилизации. В `style` рецепта доступны пять независимых коэффициентов [0,1]: `planes`, `definition`, `taper`, `landmarks`, `faceStyle`. Нулевой профиль использует прежние формы. Профиль меняет поперечные сечения мышц, степень смешивания полей, мягкие сужения конечностей, костные выступы и геометрию головы (не текстуру). Глазницы углубляются, объёмы щёк/челюсти объединяются более плавно. Скелетные узлы и положения креплений конечностей не меняются; пользовательские кисти применяются после профиля. `human-stylized.json` и `scavenger-stylized.json` — контрольные проекты, не игровые ассеты. Локальная генерация обеих моделей без предупреждений прошла. В CI включены геометрическое сравнение, браузерный round trip и штатная сварка/проверка рига примеров. Художественное качество, полная библиотека анимации и экстремальные сочетания параметров не подтверждены. Старый тест освещения кожи остаётся обязательным; в предыдущем запуске он завершился ошибкой восстановления пикселей. Основные тесты нового модуля выполняются до него.

## NEO Head & Face H1 (first craniofacial foundation)
Optional `face.enabled=1` in standalone head and Anatomy Core recipes. 18 shape parameters plus enable switch, continuous metric loft cross-sections, shared anatomical landmarks, approximate diagnostic cranial/mandibular envelopes and masseter/cheek soft-tissue volumes. Legacy generator remains default. Head Studio can display diagnostic layers; GLB export always exports skin and eyes, not diagnostic overlays. Anatomy Core preserves the original 63-node skeleton and other body modules, and native factory builds `human-h1.json` in its existing example loop. No verified anatomical reference data, cranial sutures, internal skull anatomy, teeth, complete eyelids, facial rig, expression morphs, or medical/anatomical validation in H1. Visual review required; no claim of production quality. CPU and browser regressions added.

## Skull Builder H2
Original procedural anatomy: 19 independently defined upper cranial regions and 10 mandibular regions combined into two closed meshes, plus 28 separate teeth with distinct crown families. Continuous lofts and sweeps, shared arch geometry, orbital/nasal cavities, external occipital base, jaw articulation recesses. Six independent H2 controls (arch width/depth, orbit size, ramus width, jaw opening degrees, fang length); existing H1 and head parameters drive additional proportions. Fixed-pivot diagnostic jaw rotation and individual GLB meshes are not a full facial rig. Local tests: neutral, 24-degree open, variant with fangs; all 30 meshes closed in each. VTK surface contact test on all tooth pairs with intersecting AABBs found no triangle contacts in those three samples; not full containment, occlusion, all combinations or jaw-vs-skull collision validation. No internal braincase anatomy, sutures, complete 22-bone anatomy, or automatic soft-tissue adaptation. Head Studio keeps H1 layers and provides separate H2 view/export. Anatomy reference: OpenStax Anatomy and Physiology 2e, §7.2 (https://openstax.org/books/anatomy-and-physiology-2e/pages/7-2-the-skull).

## Facial Tissue H3
Anatomy-guided muscle envelopes use the H2 bone fields to find approximate origins/insertions by ray zero crossings. Six controls, bilateral masseter, three temporalis slips, zygomaticus major/minor, levator labii, buccinator, depressor labii, frontalis, orbital and oral sphincters. Jaw opening moves mandibular insertion points; the intermediate muscle path is rebuilt, not physically simulated. Independent GLB preview/export. H1 neutral skin coverage audit is a field-sign sample test, not a physical thickness or collision solver. No automatic skin fitting, clinical anatomy validation, full facial rig or expression morphs. References: OpenStax A&P 2e §11.3, https://openstax.org/books/anatomy-and-physiology-2e/pages/11-3-axial-muscles-of-the-head-neck-and-back ; Disney Research, Anatomically Constrained Implicit Face Models (2024), https://studios.disneyresearch.com/2024/06/03/anatomically-constrained-implicit-face-models/ ; Blender Surface Deform, https://docs.blender.org/manual/en/latest/modeling/modifiers/deform/surface_deform.html . Original simplified implementation; no third-party meshes or neural models imported.

H3 refinement: continuous indexed swept fascicles and closed muscle loops replace voxel extraction for thin tips. Cranial muscle paths partially follow the bone surface; the lower oral loop follows jaw motion. Local neutral, open 24°, and altered proportions passed per-part topology tests. Neutral skin coverage samples: 1770 of 6836 outside the old H1 skin. This is explicitly a remaining fitting problem, not an accepted facial anatomy result. Visual review shows the muscle strips and attachment guides still need broader tissue sheets and better contours.

## H4 Anatomical Conform & Pose Deltas
Original opt-in surface generator. Eleven transverse bone sampling levels, constrained outward envelope and continuous facial relief. Eyelid apertures and shallow nostril recesses, separate eyeballs; four independent signed brow/mouth-corner controls use the same neutral vertex indices. Standalone Head Studio exports eight relative position morph targets; neutral H4 is available in Anatomy Core. This is not a MetaHuman implementation: no proprietary models, DNA, RigLogic, trained deformer, full facial rig, general topology correspondence across identities or automatic muscle/skin fitting. H1/H2/H3 retained. Sample field-sign audit (not physical thickness or collision test): bone outside 9364/75447 -> 2249/75447, muscle outside 1770/6836 -> 2088/6836. H3 muscle fitting remains unresolved. Artistic acceptance not claimed. References: Epic MetaHuman DNA and Rig Definition, https://dev.epicgames.com/documentation/en-us/metahuman/metahuman-dna-rig-definition-and-rig-operation ; MetaHuman From Template Mesh, https://dev.epicgames.com/documentation/metahuman/from-template-mesh ; ML Deformer, https://dev.epicgames.com/documentation/unreal-engine/ml-deformer-framework-in-unreal-engine .
