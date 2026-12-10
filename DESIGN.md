# Дизайн-система

Визуальная основа — графитовые поверхности, светлые надписи, оранжевые сигнальные элементы, тонкие линии и скошенные рамки. Композицию главной определяют широкая горная панорама, ряд чертёжных карточек и обложки ленты.

## Токены

- Фон `#111519`, поверхность `#171b20`, основной текст `#f1f3f5`, вторичный текст `#bec5cc`.
- Акцент `#ff811f` обозначает основное действие, выбранный фильтр, фокус и сохранённую закладку.
- Unbounded Variable используется в словесном знаке, Manrope Variable — в интерфейсе. Оба шрифта поставляются локально пакетами Fontsource по SIL Open Font License.
- Рамки, срезы и размеры компонентов заданы в `src/app/globals.css`. Кнопки используют общий визуальный стиль, ссылки и поля имеют заметный клавиатурный фокус. Меню и фильтры переносятся или меняют компоновку по ширине экрана.

## Иллюстрации

Панорама `hero.webp` и четыре обложки `*-cover.webp` созданы встроенным ImageGen, оптимизированы в WebP и хранятся в `public/art`. Иллюстрации тем `travel.svg`, `robots.svg`, `fpv.svg`, `ai.svg` выполнены вручную. Исходный макет использовался как визуальный ориентир для композиции и палитры.

<details>
<summary>Промпты ImageGen</summary>

- **hero.webp.** Use case: stylized-concept. Create ONLY a single 3:1 ultra-wide standalone digital illustration as the background for an industrial, graphite-and-orange technology portal. Pure artwork edge to edge, no text, no site screenshot, no logos, no frames. Fine pale ivory ink topographic contour lines, architectural/engineering blueprint grid and drafting marks on a uniform nearly-black graphite #101418 ground. Across frame jagged alpine ranges and a winding vivid safety-orange trail, black cliff foreground. In the RIGHT THIRD only, a small but clearly rendered full-body back-facing hiker in dark gear standing on the rock, pale outline and orange backpack trim, viewing mountains. At 48 percent x and 25 percent y a restrained thin orange sun made of horizontal lines. Left fifth open and quiet with only thin low terrain lines. Architectural engraving, delicate precise technical strokes, angular rock profiles, serious cold tone. Design motif orange only, no colored sky and no text. Crop visually like a cinematic 3:1 banner with all important subjects inside the central 70% vertically.
- **travel-cover.webp.** Use case: stylized-concept. Standalone landscape editorial illustration for a mountain trip feature cover, wide 16:9 composition. Layered rugged Alpine ridges in graphite and pencil-gray, engraved rock geometry and fine hash marks, brilliant burnt safety-orange sunset and orange edges on crest, a single dark small climber silhouette on the highest rock near the right side. Deliberate black lower quarter with dark rocky forms suitable for overlay text. Cinematic crisp, dramatic handmade technical ink and graphite color plate. Charcoal and orange only. Pure image, no typography, logos, borders or graphics overlays.
- **robot-cover.webp.** Use case: product-mockup. Wide 16:9 publication cover art, standalone editorial product rendering of a compact fictional hobby rover in a graphite workshop. Boxy black robot head with two round amber-orange glowing optical rings, silver chamfered machined metal edges and little twin aerials, short neck, exposed tread chassis. Three-quarter front view, centered a little right; head fully visible in upper half. Dark blurred workshop grid and discreet orange instrument strip. Precision technical aesthetics, realistic brushed materials, cinematic controlled dim light with cool gray tones. Bottom quarter in dark shade for separately overlaid heading. No text, logo, watermark or UI.
- **fpv-cover.webp.** Use case: product-mockup. Wide 16:9 publication cover art, standalone editorial product rendering of a realistic 5 inch carbon fiber FPV quadcopter on a dim charcoal engineering bench, visible orange propellers, carbon X-frame, four motors and small front FPV camera. Three-quarter view from slightly above, whole drone angled across frame and centered horizontally in upper two-thirds, no people. Near black background with graph-paper detailing and dark black lower quarter for separately overlaid text. Strong industrial graphite / vivid safety orange palette, precise materials, moody side lighting. No text, logos, frames or UI.
- **ai-cover.webp.** Use case: product-mockup. Wide 16:9 publication cover art, standalone editorial close-up rendering of a square dark ceramic compute chip with burnished gray rim mounted on a matte graphite circuit board, intricate circuit traces fading into darkness, a few vivid safety orange illuminated paths including a glowing orange square outline on the chip. Precise industrial design, black studio mood, instrument-like crossed projections, sharp main subject in upper two-thirds, lower quarter stays dark for overlaid copy. No lettering, watermarks or UI.

</details>


## Административный редактор v0.1.0-e

От 1024 px используется левая закреплённая панель шириной 220 px; свёрнутое состояние оставляет функциональную полосу 64 px. На меньших экранах навигация раскрывается над формой. Панель инструментов прокручивается по горизонтали; контекстные действия переносятся. Значки Lucide, подсказки и меню сохраняют графитово-оранжевые токены. Ссылки сильнее выделены только внутри редактора. Публичная главная и её центрирование в этом этапе не меняются.

## Медиатека и ImageBlock v0.1.0-f

Медиатека входит в боковое меню владельца. В панели расположены область загрузки, поиск, сетка миниатюр и данные выбранного файла. Выделение использует сигнальный оранжевый цвет. Выбор обложки и вставка изображения используют один модальный диалог с загрузкой, поиском и предпросмотром. Клавиша Escape закрывает диалог. Предупреждение рядом с выбором объясняет публичность общего изображения. В статье ImageBlock использует доступную ширину или компактный вариант до 560 px, сохраняет пропорции и показывает подпись под изображением. Сетка и диалог перестраиваются по ширине экрана в существующих токенах панели управления.

Владелец подтвердил пользовательскую приёмку 22/22 без замечаний. Иллюстрации для проверки интерфейса взяты из отдельного тестового окружения. [Скриншоты v0.1.0-f](screenshots/v0.1.0-f/).
