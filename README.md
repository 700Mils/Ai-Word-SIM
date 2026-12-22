# AI World Simulator

A browser-based AI world and character simulator. You act as the Game Master: create characters and worlds, guide events, and let character behaviour and AI-driven simulation shape what happens.

**Live app:** https://700mils.github.io/Ai-Word-SIM/  
**AI Art Studio:** https://700mils.github.io/Ai-Word-SIM/ai-art-studio.html

## Start here

- Open the live app above to use the simulator.
- Read [the source code map](docs/CODE_MAP.md) before editing the code.
- The main application currently lives in [`index.html`](index.html).
- The shared image and animation workspace lives in [`ai-art-studio.html`](ai-art-studio.html) and [`ai-art-engine.js`](ai-art-engine.js). It opens standalone or inside the simulator from the **AI Art Studio** button. Its manual editor imports existing artwork and supports pixel edits, moving the drawing, hand-built frame timelines, and playback without an AI key.

## Find a feature in the code

Open `index.html` and use **Ctrl+F** to search for one of these section banners:

| Search for | Feature |
|---|---|
| `01. CHARACTER ANIMATION EDITOR` | Sprite animation and frames |
| `02. LOCAL WORLD STATE AND SAVE UI` | Local save snapshots |
| `03. CORE WORLD CONTROLS` | Board, movement, rendering and character creation |
| `04. DIALOGUE, STORY, AND VOICE` | Dialogue, story playback and voices |
| `05. CHARACTER LIBRARY AND WORLD HISTORY` | Character library and event history |
| `06. WORLD AI AND SIMULATION` | AI prompts and world simulation |
| `07. ACCOUNT AND CLOUD WORLD MANAGEMENT` | Accounts and cloud worlds |
| `08. SAVE RECOVERY AND CLOUD SYNCHRONISATION` | Backups, recovery and sync |
| `09. CHARACTER ABILITIES AND ADVANCED EDITOR` | Abilities and advanced character settings |
| `10. DICE AND CHARACTER ACTION CONTROL` | Dice and AI action control |
| `11. BATTLE MODE` | Battle interface and combat logic |
| `AI Art Studio` | Optional AI tools plus a no-AI editor for importing drawings, pencil/eraser edits, moving artwork, frame-by-frame animation, GIF and spritesheet export |

## Project layout

```text
Ai-Word-SIM/
├── index.html          # App markup, CSS, and simulator JavaScript
├── ai-art-studio.html  # Standalone AI Art Studio (also embedded in the simulator)
├── ai-art-engine.js    # Shared image, animation, pixel-editing, and export engine
├── studio.html         # Legacy URL redirect to the shared AI Art Studio
├── vendor/             # Local GIF encoder, same-origin worker, and MIT license
├── README.md           # Project overview and quick navigation
└── docs/
    └── CODE_MAP.md     # Detailed feature/function map
```

## Development notes

- Keep commit titles descriptive and explain the user-visible change.
- Prefer small commits that focus on one feature or fix.
- Add or update source comments when introducing a major system.
- Check JavaScript syntax after code changes and test the affected feature in the browser.
- Do not put privileged Supabase credentials in frontend code.
- The AI Art Studio does not call OpenAI, Replicate, Stability, Runway, or another paid generation API. AI sprite generation uses the free LiliPixel model, which runs on your own computer through `ai-generator-server.py` (see [README-AI-GENERATOR.md](README-AI-GENERATOR.md)). The manual editor, procedural placeholder generator and exports work in any browser without it. `tessera-model.js` and `tessera-worker.js` are an older in-browser model experiment that the Studio page no longer loads.

## Architecture note

The application currently uses one main HTML file with an inline script. The numbered sections make the source easier to navigate, but the code has **not** yet been split into independent JavaScript modules. That larger refactor needs careful testing because existing systems share state and HTML event handlers.
