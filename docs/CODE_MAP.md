# Source Code Map

This guide describes the current implementation in `index.html`. The app is still a single-page application, so the JavaScript systems below are sections inside the main script rather than separate modules.

## Main file

- `index.html` — page markup, styling, and simulator logic.
- `README.md` — project overview and quick navigation.
- `docs/CODE_MAP.md` — this detailed source map.
- `ai-art-studio.html` — standalone AI Art Studio; the simulator embeds this same page in an overlay.
- `ai-art-engine.js` — shared AI generation, image editing, pixel editing, animation-frame, GIF, spritesheet, and IndexedDB project logic.
- `studio.html` — backwards-compatible redirect to the shared AI Art Studio.
- `vendor/gif.js` and `vendor/gif.worker.js` — locally hosted GIF encoder and same-origin worker, with the MIT notice in `vendor/GIFJS-LICENSE.txt`.

## JavaScript sections

Search for the exact numbered banner in `index.html` (Ctrl+F).

| Section banner | What it contains | Useful functions |
|---|---|---|
| `01. CHARACTER ANIMATION EDITOR` | Animation frames, timeline, playback, sprite resizing | `currentChar`, `captureFrame`, `loadAnimationEditor`, `resizeCharacterPixels` |
| `02. LOCAL WORLD STATE AND SAVE UI` | Snapshot creation and local save-list refresh | `snapshot`, `refreshSaves` |
| `03. CORE WORLD CONTROLS` | Commands, board sizing, rendering, movement, character creation | `command`, `sizeBoard`, `render`, `move`, `addCharacter` |
| `04. DIALOGUE, STORY, AND VOICE` | Character dialogue, portraits, subtitles, story triggers and voice options | `speakDialogue`, `showSubtitle`, `playNextStory`, `checkStoryTriggers`, `loadVoices` |
| `05. CHARACTER LIBRARY AND WORLD HISTORY` | Character archive/library, autosave scheduling, event and social history | `saveCharacterLibrary`, `archiveCharacter`, `renderLibrary`, `recordEvent`, `renderWorldHistory` |
| `06. WORLD AI AND SIMULATION` | AI status, prompt construction, AI-driven turns and non-AI simulation | `requestAI`, `buildWorldPrompt`, `aiSimulationTurn`, `runWorldTurn`, `simulationTurn` |
| `07. ACCOUNT AND CLOUD WORLD MANAGEMENT` | Account status, Supabase sign-in UI, cloud world listing, loading and saving | `initAccountSystem`, `refreshCloudWorlds`, `cloudSaveCurrent`, `cloudLoadSelected`, `importLocalWorld` |
| `08. SAVE RECOVERY AND CLOUD SYNCHRONISATION` | IndexedDB, backup snapshots, cloud sync, restore and recovery | `idbOpen`, `safeSnapshot`, `cloudSyncNow`, `scheduleCloudSync`, `restoreSafeSnapshot` |
| `09. CHARACTER ABILITIES AND ADVANCED EDITOR` | Ability description interpretation, ability effects and advanced character UI | `getAbilities`, `abilityDamage`, `applyAbility`, `updateAdvancedUI` |
| `10. DICE AND CHARACTER ACTION CONTROL` | Dice queue, roll UI, modifiers and controlled AI turn handling | `queueRoll`, `updateDiceUI`, `controlledAITurn` |
| `11. BATTLE MODE` | Battle teams, combat log, dialogue, HP, battle display, rolls and turns | `battleTeams`, `battleLog`, `battleRefresh`, `battleOpen`, `battleRoll`, `battleApply`, `battleFellowTurn` |

## AI Art Studio

The **AI Art Studio** button in the simulator opens `ai-art-studio.html` in an iframe overlay. The same page is also available directly as a standalone app. Both use the one shared `ai-art-engine.js` file; there are not two separate copies of the generator. It supports image generation, image-to-image editing, pencil/eraser/move/fill/eyedropper/line/rectangle tools, adjustable pixel dimensions, undo/redo, multi-frame AI animation generation, PNG export, GIF export, spritesheet export, and IndexedDB project storage. Image API requests require a user-provided OpenAI API key and may incur separate API charges.

## Manual drawing and animation (no AI required)

Open `ai-art-studio.html` and use **Manual drawing & animation editor**. Create a blank canvas or import a PNG/JPG/WebP or other browser-supported image, then edit it with the pencil, eraser, bucket fill, eyedropper, line, rectangle, or drag the whole drawing with **Move drawing**. Set a pixel width and height to resize all frames with nearest-neighbour scaling, and use undo/redo while editing. Use blank/duplicate/delete frame controls and the timeline preview to create frame-by-frame animation. The same PNG, GIF, and spritesheet export actions work with manually created frames. The manual tools do not call the image API and do not need an API key.

When embedded in the simulator, **Send to simulator** sends the current edited sprite and animation frames to the selected character. If no character is selected, the simulator creates one from the project name. The message bridge is near the end of the main script in `index.html`, labelled `AI ART STUDIO → SIMULATOR`.

## Styling and page layout

The `<style>` block near the top of `index.html` controls the visual design and responsive layout. The page markup follows it, then the main `<script>` block contains the application logic.

When changing a visual feature:
1. Find its HTML element or dialog in the page markup.
2. Find the related class or ID in the `<style>` block.
3. Find the event handler or rendering function in the numbered JavaScript sections.
4. Check both desktop and narrow-screen CSS before considering the change complete.

## Data and integrations

- **Local browser storage:** keeps guest/local world state and recovery copies in the browser.
- **IndexedDB:** provides an additional snapshot recovery layer.
- **Supabase Auth and Database:** account and cloud-world functionality.
- **AI provider request:** handled through `requestAI`; inspect this function before changing model request format or key handling.

Do not put Supabase service-role secrets or other privileged credentials in browser code. The browser must only use public client credentials protected by database Row Level Security.

## Safe editing workflow

1. Read the relevant numbered section and its callers before editing.
2. Search for the function name to find all call sites.
3. Keep unrelated systems unchanged.
4. Run a JavaScript syntax check after edits.
5. Test the affected feature in the deployed app, including an ordinary flow and an error/edge case.
6. Update this map when a new major system is added or a section is moved.

## Current architecture limitation

The simulator is still a single HTML page with a large inline script. The section banners make it navigable now, but they do not create true module boundaries. A later, separate refactor can move systems into files such as `js/battle.js`, `js/saves.js`, and `js/characters.js`. That should be done carefully because the current functions share global state and are called directly from HTML event attributes.
