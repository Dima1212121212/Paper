# Papercraft Studio

Double-click **start-studio.cmd** from this folder, or run `python studio.py`.
Restart the launcher after a studio update and keep its window open while you work. The studio opens at
http://127.0.0.1:8764/ and includes the V6 Three.js spruce, its artwork, and a
local copy of the Papercraft scene QA modules.

## Редактор сцен

Открой **Papercraft Studio** с рабочего стола или выбери **Scene editor** в верхней панели.
В **Библиотеке** выбери ассет и нажми **Добавить**. Один ассет можно разместить несколько
раз. Слева в окне предпросмотра режим **Объекты** позволяет выделить экземпляр и
перетащить его на площадке: все его ключи сдвинутся вместе. Кнопки **±15°** поворачивают
всю траекторию. Чтобы удалить один экземпляр, выдели его и нажми **Удалить объект**.
В режиме **Камера** перетаскивание меняет угол обзора.

**Тёмная тема** включена по умолчанию; переключатель слева от **Открыть JSON**
запоминается в браузере и не меняет освещение рендера. **Источник света** открывает
вид с позиции основного источника. Перетаскивание перемещает его вокруг сцены,
колёсико приближает или отдаляет. Повторное нажатие или Esc возвращает прежний вид.
Позиция источника сохраняется в JSON и применяется при экспорте; сам вид от
источника нужен только для редактирования. Яркость настраивается отдельно.

У каждого экземпляра своя дорожка. Переведи курсор на нужную секунду и нажми
**Добавить ключ**. Задай в выбранном ключе X, Z, поворот и процент сборки
(0% — плоская развёртка, 100% — собранный объект). Между ключами позиция, поворот
и свёртка меняются автоматически. Готовые команды **Собрать / Разобрать** записывают
начало и конец действия на выбранной дорожке. Можно продлить общую длительность,
чтобы разнести действия по времени или наложить их друг на друга.

**Проверить сцену** использует штатные проверки опор, пересечений и кадра.
Экспорт повторяет проверку и блокируется на ошибках геометрии. Кадрирование
остаётся предупреждением. **Сохранить JSON** создаёт переносимый файл сцены v2;
черновик также восстанавливается в том же браузере. Старые JSON v1 по-прежнему
открываются в режиме **Один ассет**. В MP4 не попадают выделение объекта и элементы
интерфейса.

## Load an asset

Choose an item under **Asset**. The picker reads PNG cutouts and solid GLB
models from the shared Papercraft [assets](../assets/) folder and from the
studio's own `assets/` folder. Add files to either folder, then click
**Refresh assets**. Existing Roman paper cards use the PNG entries. Choose the
`Solid_Props` entries for the built volume models.

The **Folded paper /** entries use editable panel patterns from the shared
library. Assemble and Disassemble drive their hinges while the base stays on
the terrain. The **Folded paper library** link opens the playback gallery for
all 15 models. Check the flat net and fold sweep before placing a model near
the terrain edge.

The thickness field is the full depth in scene units. V6 uses a two-card cross
with an adjustable slot. Other PNGs become single hinged cards using the image
alpha, so use a transparent-background PNG for a cutout. Solid GLBs retain their
shape and materials with a depth scale. Use static, self-contained GLBs with
embedded textures and measurable depth. Other assets rise and lower on a single
hinge during Assemble and Disassemble.

Saved JSON records the asset's library path and thickness. Keep the asset in its
folder when reopening the file. Earlier spruce settings reopen at the original
0.018 thickness.

## Edit and export

1. The studio starts with a spruce sample sequence. Add steps and use the
   arrows to reorder them. Hold keeps the current pose.
2. On a Move on terrain step, enter X and Z or use **Pick on terrain** and click
   the platform. The move interpolates from the previous location.
3. Drag the preview to set the starting camera angle and scroll to zoom.
   **Camera start** also gives you numeric controls and an aim point. Choose
   Static, Orbit, Crane, or Push / pull on each step. The signed amount controls
   distance and direction, and the step duration controls travel time.
4. Set the assembly and disassembly speed multipliers, sway frequency,
   amplitude and settling time, and sun position and intensity in the panels.
   Scrub to the beginning and press **Play** to review the whole sequence.
5. Use **Check scene** to see intersections, support problems, and framing
   warnings. **Save settings** downloads a JSON file that **Open settings** can
   restore. **Export MP4** rechecks the entire sequence and blocks on geometry
   errors. The studio downloads a silent 1600 x 900 H.264 video at 30 fps and
   stores a copy in `renders/`.

The scene check uses conservative card or model volumes, the spruce cut slot,
and support against the terrain mesh. It
samples twice per video frame. Camera warnings are advisory. The scene can be
up to 120 seconds long and the studio runs one export at a time.

## Requirements

Python 3.10+ and a WebGL-capable browser for preview. Export uses Playwright
Chromium and FFmpeg with libx264. The workspace Python already has these
dependencies. On another machine, install them with:

```powershell
python -m pip install playwright imageio-ffmpeg
python -m playwright install chromium
```

A system FFmpeg on PATH takes precedence over the bundled Python binary.

## Production

For new folded assets, start with [Studio V1 production](PRODUCTION.md). See [validation and CLI commands](VALIDATION.md) for pilot reproduction and the socket-free Playwright fallback.
