# ИСКАЖЕНИЕ · Два испытания Creature Factory v2

[Инструкция](../../AI_CREATURE_FACTORY.md) · [Версия производства](https://github.com/rinatrakhimgulov-bit/Game/commit/5542c8d96dc1659f6903198a8f0cbd039940388c) · [GitHub Actions](https://github.com/rinatrakhimgulov-bit/Game/actions/runs/49235281442) · [Полная галерея](https://github.com/rinatrakhimgulov-bit/Game/tree/factory-5542c8d96dc1659f6903198a8f0cbd039940388c) · [ZIP с лабораториями, 18,6 МиБ](https://github.com/rinatrakhimgulov-bit/Game/archive/refs/tags/factory-5542c8d96dc1659f6903198a8f0cbd039940388c.zip)

Оба задания произведены одной ревизией без редактирования кода между персонажами. В исходный каталог противники не добавлены. При предупреждении GitHack выберите **Open the page**.

| | Потрошитель | Могильный гончий |
|---|---|---|
| Браузер | [3D](https://raw.githack.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/lab/ravager-character.html) · [Бой](https://raw.githack.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/lab/ravager-battle.html) | [3D](https://raw.githack.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/lab/gravehound-character.html) · [Бой](https://raw.githack.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/lab/gravehound-battle.html) |
| Реальный кадр | ![Потрошитель](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager/guard.jpg) | ![Могильный гончий](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound/guard.jpg) |
| Данные | [Задание](../jobs/ravager.json) · [Пакет](https://github.com/rinatrakhimgulov-bit/Game/tree/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager) · [Отчёт](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager/report.json) | [Задание](../jobs/gravehound.json) · [Пакет](https://github.com/rinatrakhimgulov-bit/Game/tree/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound) · [Отчёт](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound/report.json) |
| Геометрия | [Модель](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager/enemies_ravager.glb) · [27 модулей](https://github.com/rinatrakhimgulov-bit/Game/tree/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager/modules) | [Модель](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound/enemies_gravehound.glb) · [28 модулей](https://github.com/rinatrakhimgulov-bit/Game/tree/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound/modules) |
| Движение | [40 костей](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager/rig.json) · [Анимации](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/ravager/animations_ravager_motion.glb) | [29 костей](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound/rig.json) · [Анимации](https://raw.githubusercontent.com/rinatrakhimgulov-bit/Game/factory-5542c8d96dc1659f6903198a8f0cbd039940388c/gravehound/animations_gravehound_motion.glb) |
| Опоры и атака | Две задние, вынос кисти | Четыре лапы, бросок головой |
| Отдельные элементы | Гребень, плечевые шипы, две цепочки отростков, хвост из 3 звеньев | Рёбра и костная грива, челюстные шпоры, хвост из 6 звеньев с раздвоением |
| Треугольники основы до и после упрощения | 83 256 → 22 000 | 78 672 → 22 000 |
| Всего треугольников | 34 944 | 35 578 |
| Модель, байт | 1 994 600 | 2 026 160 |
| Анимации, байт | 223 768 | 161 236 |
| Игровой комплект с картами, байт | 2 514 664 | 2 469 972 |
| Ключевые моменты / клипы / JPEG | 172 / 13 / 12 | 172 / 13 / 12 |
| Нижняя вершина над полом по проверенным ключам | 2,86 мм | 2,81 мм |
| Статус | `ready_for_review` | `ready_for_review` |

## Что удалось проверить

1. Скачан публичный архив тега. Пройдены проверка ZIP и сверка 52 файлов «Потрошителя» и 53 файлов гончего по манифестам. Все 59 GLB, включая библиотеки движений и отдельные части, побайтно совпали с локальным результатом. Локальная дополнительная проверка Khronos glTF Validator вернула 0 ошибок и 0 предупреждений. Это проверка формата.
2. Обе мягкие основы состоят из одной связной компоненты. Измерено 0 открытых рёбер и 0 рёбер с более чем двумя смежными треугольниками. На первом прогоне при падении обнаруживалось проникновение под плоскость пола. После коррекции положения таза, лап и хвоста срабатываний порогов опоры не осталось. В восьми позах дополнительно подсчитаны пересечения заданных деталей с телом.
3. Открыты все четыре публичных HTTPS-адреса в мобильном окне Chromium 390 × 844. Проверены идентификаторы загруженных моделей и переход ко второму ходу после центрального удара. В кадре читаются разные оси корпуса, количество опор и характер атаки. На мелких планах заметны повторяемость фактуры, стилизованные глаза, отдельные границы костных накладок и резкий сгиб двуногого при падении. Нужна художественная оценка в движении. Полное соответствие фотореалистичному эталону не установлено.
4. Локально выполнены `npm test`, `npm run build`, тесты контракта обеих версий и изолированной регистрации. В смешанной очереди `ravager`, `gravehound`, `raider`, `hollow` обе модели v1 совпали по SHA-256 с [предыдущим выпуском](RESULTS.md), сохранив пять и два замечания соответственно. [Сборка обычного клиента](https://github.com/rinatrakhimgulov-bit/Game/actions/runs/49235281413) также прошла.
5. Blender 4.3.2 в фоновом режиме прочитал скелет на 40 костей. При отдельном тесте [адаптера](../tools/prepare_part.py) проектная часть `Brow` преобразована в статический GLB из 126 треугольников. Во временной копии подтверждены импорт этой детали на кость головы, изгиб и сужение, подстановка внешней карты нормалей и совместимой библиотеки движения. Импорт и `check-motion.mjs` прошли. Сторонняя нейросеть в этом тесте не участвовала.

## Границы проверки

Не проверялись физические устройства iOS и Android, FPS, расход видеопамяти, все промежуточные кадры, все попарные столкновения, полёт, генерация из изображения и фактическое слияние в игру. Задания v2 работают в отдельных тестовых лабораториях. [Третий независимый эксперимент](THIRD_CREATURE.md) оставлен новому помощнику.

Контрольные суммы SHA-256 основных GLB

- `ravager` — `621ff91b3c0d9c9d15debcb172519c9afbb8abcc18468297ba1c07bcc6ddda23`
- `gravehound` — `9ef36b94d819dd972f15065adb4b6a2fd5d4b0ad72d5594e667afdd45a6347d4`
