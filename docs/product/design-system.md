# Visual Design System

## Direction

Use the Quiet Celestial Editorial Paper direction across every public route.
Keep the interface warm, restrained, and editorial rather than dark, glossy, or
pastel-heavy.

## Semantic Tokens

| Role           | Value     | Usage                                        |
| -------------- | --------- | -------------------------------------------- |
| Canvas         | `#FBF7F2` | Page background                              |
| Paper          | `#FFFDFC` | Cards and workspaces                         |
| Ink            | `#3A2633` | Primary text                                 |
| Muted ink      | `#66515D` | Secondary text                               |
| Action         | `#704158` | Actions, focus, selection, editorial accents |
| Action hover   | `#5E334C` | Hovered primary actions                      |
| Action pressed | `#4F293F` | Pressed actions and controls                 |
| On action      | `#FFFDFC` | Text and icons on action surfaces            |
| Blush          | `#E9D2DD` | Selected controls and Daily question inset   |
| Strong blush   | `#DFC2D0` | Hovered and pressed blush surfaces           |
| Border         | `#8B737F` | Interactive boundaries                       |
| Divider        | `#D9CCD2` | Non-interactive separators                   |
| Gold           | `#B7863E` | One-pixel decorative lines only              |
| Danger         | `#8C2F4A` | Action failure feedback                      |
| Success        | `Action`  | Action success feedback                      |

Define implementation values once as `--ts-*` properties in
`src/app/globals.css`. Components should consume semantic `ts-*` utilities
instead of palette utilities or color literals.

## Shape And Type

- Use a 14px radius for major workspaces.
- Use a 12px radius for cards and rectangular controls.
- Use a 16px radius for the Daily question inset.
- Use a fully rounded shape only for compact segmented controls.
- Use the display serif for hero headings, card names, and the Daily question.
- Use the sans-serif stack for body text and controls.
- Keep Korean display text unbroken by word with `word-break: keep-all`.
- Balance English display headings with `text-wrap: balance`.
- Keep paper shadows on panels and cards rather than controls.

## Decoration

- Use at most one small celestial cluster in a section.
- Do not add extra constellation decoration when a card glyph is present.
- Keep gold to one-pixel decorative strokes.
- Do not use hearts, glitter, candy gradients, or multiple pastel accent colors.

## Tarot Illustration System

- Present tarot illustrations in one consistent `5:7` portrait frame.
- Use a warm hand-painted storybook finish with soft gouache texture, restrained
  celestial symbols, and a recurring human cast. Keep characters at roughly a
  natural five-to-six-head proportions so the deck feels gentle without
  becoming chibi or toy-like.
- Let the scene, gesture, landscape, and one or two card symbols carry the
  meaning. Do not place card names, numerals, captions, logos, or UI text inside
  the illustration.
- Use the shared back for face-down choices and while art loads. Every one
  of the 78 stable card ids maps to one approved `/cards/` illustration in
  the active release. A load failure exposes retry UI and never substitutes a
  typographic or glyph card front.
- Keep the card back identical across cards. Fill the `5:7` frame
  with a bilaterally symmetric outer and inner border plus one central celestial
  medallion that stays legible at the smallest rendered preview.
- Make card art the visual anchor in main and shared spreads. At narrow widths,
  compact the metadata beside the art without lengthening the path to the
  reading result.
- Illustration-only colors may extend beyond the interface tokens. Their frame,
  surrounding paper, borders, controls, focus states, and text must still use
  semantic `ts-*` tokens.
- A generated image is a source asset, not a finished deck card. Crop it into the
  common frame, inspect faces and hands, remove accidental text or artifacts, and
  verify visual continuity before shipping it.

## Interaction States

- Draw interactive boundaries with the border token; do not rely on shadow or
  fill alone.
- Present topic selection as one visible native select with a 48px minimum
  height, a clear interactive boundary, and the current topic in the control.
- Show the active locale with a persistent action inset stroke and weight
  change.
- Show keyboard focus with a two-pixel action outline. Keep a two-pixel offset
  by default. Merge the topic-select and optional-situation textarea outlines
  into their control boundaries so they do not read as detached second borders.
- Keep hover and pressed states within the action and blush token families.
- Reduce animation and transition durations when reduced motion is requested.

Verify package fields through their public labels and app-owned wrapper classes.
Keyboard focus checks compare the visible field before and after focus. Internal
frame geometry belongs to the package tests; consumer tests do not depend on
the number or order of its DOM wrappers.

## Page Architecture

- Wrap every public page in the shared `SiteShell`. The shell owns the canvas,
  the canonical `max-w-6xl` frame, responsive page gutters, the brand home
  link, locale switch, and footer navigation.
- Keep the shell width stable across routes. Editorial pages may constrain
  their article inside the shell, but must not narrow or reimplement the header
  or footer.
- Use one of three page archetypes inside the shell:
  - Workspace pages organize mutable setup, committed results, and editing
    states around the user's current task.
  - Catalog pages put browsable choices before supporting methodology and keep
    repeated choices visually quieter than the selected destination.
  - Editorial pages use a readable inner measure for guides and daily content
    without changing the surrounding shell.
- Treat setup, result, and edit-next-draw as separate workspace layouts. Do not
  reserve a short or empty result column beside a substantially taller setup
  form. A result may use the full content width. Preparing the next draw reuses
  the initial setup layout and deck preview; committed result content is hidden.

## Action Hierarchy

- Use at most one filled primary action in one task region. A region is a
  visually bounded form, result panel, or call-to-action section.
- In eligible Korean results, make instant reading primary if it can use
  the current question. Otherwise make copy primary. Generation always
  requires an explicit click. Copying never requests a reading.
- Use secondary or text-link treatment for repeated catalog choices, locale
  controls, disclosures, navigation, and supporting actions.
- Do not use blush fill or a two-pixel action border to make an optional panel
  compete with the primary task. Reserve that emphasis for selection,
  reflection content, or the single dominant call to action in a region.

## Catalog Browsing

- Put the question catalog immediately after its introduction. Supporting
  method, comparison, and worked-example content follows the catalog.
- Group a long catalog by stable category in native disclosure elements. Open
  only the first category by default, keep every category summary visible, and
  keep all question links in server-rendered HTML.
- Preserve stable category fragment ids when changing presentation so existing
  deep links still land on the corresponding category summary.
- Use card shadows sparingly in repeated lists and keep every repeated question
  action secondary. Density should communicate a browsable collection, not a
  wall of competing primary actions.

## Structural Regression Prevention

- Test the shared shell at 390px and 1280px. Header and footer boundaries must
  use the same gutters on every public route, and no route may overflow
  horizontally.
- Cover Korean and English plus workspace setup, result, and edit-next-draw
  states. Check structure and action hierarchy as well as copy and state
  transitions.
- Keep a source-level adoption test for the shared shell and a component test
  for its brand link, locale control, landmarks, and footer navigation.
- For catalog changes, test stable fragment ids, default disclosure state,
  disclosure interaction, and the complete server-rendered link set.
- When a new action or panel is added, review the whole task region at mobile
  and desktop widths. A passing token audit alone does not prove that page
  hierarchy or density remains coherent.

## Reading Flow

- Present topics as one labeled native select. Group its options by the
  relationship, career, and self (`나와 일상` / `Me & daily life`) life areas
  while keeping stable topic ids and the current topic visible. Put the active
  spread count in the draw action instead of repeating it in every topic label.
- When the selected topic belongs to `money-life`, keep a compact localized
  self-reflection and non-financial-advice notice directly below the
  topic/question control and repeat it with the committed result.
- Arrange topic copy, reading-preference groups, and question options side by
  side when the setup form has at least 40rem of content width. Stack them in
  narrower forms, including the desktop side panel; keep radio options in two
  columns with their 48px targets.
- Let users either draw with the broad topic or choose a specific question.
  Selecting a question may adjust the broad topic to match; clearing only the
  question keeps that adjusted topic. Close the question picker and return
  focus to its summary after either action.
- Offer three localized shortcuts from the selected area's question catalog.
  Show the full selected question before the draw. Pressing its shortcut
  again clears the question and keeps the current topic.
- Offer seven face-down cards in one row. Reveal picks in selection order,
  allow undo before reveal and let the draw button fill the remaining slots
  without duplicates. Changing the spread starts a fresh hand.
- Keep a single optional situation field before the full question picker.
  Explain how the text is used before entry and preserve locale handoff and
  next-draw cancellation. Keep four initial rows and allow resizing.
- Keep card count directly visible before the deck in setup and next-draw
  preparation. Use one shared rounded track with two equal, centered native
  radio choices and at least 48px targets. Show the selected segment with
  blush fill, an action inset stroke, and stronger text weight instead of a
  separate radio dot. Keep visible keyboard focus and forced-color selection.
  Use product-owned native radio markup because Measure Twice does not expose
  a marker-free segmented appearance; do not override package-private CSS.
  Keep choices visible but disabled until hydration so the native selected
  state cannot disagree with the draft. Do not hide either count behind a
  disclosure. The default draw remains usable without selecting an option.
- Keep the suggested-question catalog in its own disclosure so direct writing
  and inspiration remain optional.
- Show the topic, shortcuts, card count, deck and one draw action above the
  optional text field and disclosure. Keep the full default draw action visible
  at 320 × 740, 360 × 740 and 390 × 844 without an overlay. Allow scrolling on
  shorter screens. The desktop example shows labeled sample artwork and
  never represents the upcoming draw.
- Mount larger 5:7 artwork only while card details are open: 140px on narrow
  screens and 180px from 640px. Synchronize with restored disclosure state,
  reuse loading and retry behavior, and do not replay the reveal.
- Put prompt copy and eligible instant reading in the same result action group
  for the first draw and all later draws. Do not show a separate introduction or
  provider links. Announce copy success once; on failure open and select the
  full prompt for manual copy. Copying never opens or contacts an AI.
- Treat setup, committed result, and edit-next-draw as distinct modes. Preparing
  the next draw shows only its choices and focuses its heading. Preserve the
  committed result in state; cancelling discards the draft, restores the result
  and trigger focus, and does not replay the card reveal.
- After a successful reading, prioritize asking again with the same cards
  when custom questions are enabled. A follow-up opens a blank focused
  editor. Show what OpenAI will receive and let the reader remove prior
  turns. Send up to two preceding exchanges only when the reader explicitly
  requests a follow-up on the same draw. Keep them in page memory through
  failure or cancellation. Direct edits start a new question. Never add
  earlier exchanges to copied prompts, locale handoff, shares or analytics.
  A new draw clears the exchanges and never calls AI automatically.
  Where questions are unavailable and no direct context was entered,
  prioritize same-settings redraw. Keep next-draw edits secondary.
- Keep preset-question changes inside the next-draw draft so cancelling restores
  the committed result and private context. Do not use catalog navigation as a
  draft control. Locale navigation uses the committed result and may discard an
  uncommitted next-draw draft. Show this consequence beside the language controls
  while preparing a draw.
- Start each result with a compact three-column card overview containing card
  approved card art, neutral draw order, and the exact card name.
  Keep full card meaning in the later details
  disclosure so three- and six-card results reach the prompt action quickly.
- Fit each overview frame inside its own column. Use at most 80px of art below
  640px and 112px above it, shrinking in narrow columns while retaining the 5:7
  ratio and keeping retry controls inside the frame.
- On eligible Korean results with custom questions enabled, explain that
  the typed text goes to OpenAI on an explicit reading request. Otherwise
  include it only in the copied prompt and make copy primary when text
  exists. Exclude it from shares and analytics in every mode. Reserve
  notice space so restored text does not move controls under a pointer.
- Place the action group before the generated prompt, details, sharing options,
  and shared-reading creation. Keep the same copy action available when instant
  reading fails; do not add a second recovery copy control.
- Keep same-card answer-style controls separate from copy-only context. Explain
  before changing style that an existing instant reading will be cleared and
  must be requested again. Copy-context edits update the prompt immediately,
  not the clipboard or instant reading. Neither control redraws cards or
  rewrites draw-style provenance. Keep both separate from next-draw preparation.
- Keep the full generated prompt available for review and manual-copy recovery,
  but collapse it by default.
- Keep the entertainment and advice disclaimer visible outside collapsed
  disclosures on both generated and shared results.
- Move focus to the result heading after a user draw. Do not move focus for a
  restored or shared URL.
- Move focus to the selectable prompt or manual share URL when a copy or share
  action fails.
- Keep the exact ordered card-name list visible beside the primary prompt-copy
  action so users can verify what will be sent before opening the full prompt.

## Card Draw Motion

- Render drawn cards, the prompt, and analytics state immediately without a
  loading timer.
- Animate only user-initiated draws. Do not replay the reveal for restored or
  shared URLs.
- Use a 520ms alternating paper-card deal and one 480ms card-back-to-face flip,
  with an 80ms per-card stagger and a 120ms flip offset.
- Keep the shared card back visible while approved art loads. Start the
  two-sided flip only after the image is ready, and expose a retryable asset
  error when it fails. Do not block ready cards behind a slower card.
- Rotate only the `5:7` art plane from zero to 180 degrees so the physical back
  turns away as the front turns in. Do not rotate the article, exceed one
  180-degree flip, or add a shuffle delay, glossy light sweep, or particle
  effect.
- Restart the sequence when the user draws again. Do not restart it for reading
  style changes.
- Set both animation duration and delay to effectively zero when reduced motion
  is requested.

## Exceptions

Keep third-party brand artwork in its official colors. Surrounding button
borders, focus, hover, and pressed states still use semantic Tarot Spark tokens.

## Instant Reading Presentation

- Explain availability beside the selected topic before drawing, using the same
  taxonomy gate as generation. Do not promise direct interpretation when the
  locale, topic or server flag does not support it. Feature-off operation keeps
  the ordinary prompt-copy flow.
- Keep the reading body at 16px on narrow screens and 18px from 640px, with a
  40rem maximum reading width and generous leading. Preserve the card overview,
  outer workspace and action widths. Use one visible reading title and retain
  an accessible success-focus target.
- Show the loading message with cancellation and show a retry action after
  failure. Do not render a reading panel before an explicit request.
- Observe the shared result action group for the existing `result_view`
  event. Do not attach a second impression to the reading output.
