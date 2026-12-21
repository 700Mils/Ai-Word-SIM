/* ==========================================================================
   LOCAL PIXEL AI — prompt-guided procedural sprite generator
   Runs entirely in the browser. No API key, server, account, or paid credits.
   This is a procedural art engine, not a downloaded neural-network model.
   ========================================================================== */
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function random(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14) >>> 0) >>> 0) / 4294967296;
    };
  }

  const palettes = {
    fire: ["#49202b", "#9c3540", "#ed7545", "#ffc46b", "#fff0c2"],
    ice: ["#263b60", "#477da5", "#83c9d5", "#d5f5ed", "#ffffff"],
    nature: ["#263d32", "#47734b", "#80a85b", "#c6d58a", "#f2e7b8"],
    shadow: ["#24243b", "#454568", "#756b91", "#b0a2b8", "#eee0d6"],
    royal: ["#35294f", "#65518b", "#a47db1", "#e0b8a0", "#fff0d1"],
    gold: ["#49351f", "#8a5d2e", "#c28a3d", "#e8c36b", "#fff0bc"],
    ocean: ["#1c3546", "#286477", "#399a9b", "#8bc9b2", "#e4e9c9"],
    pink: ["#512c4a", "#984f78", "#d77e9d", "#f2b7ae", "#fff0dc"],
    mono: ["#202733", "#46515f", "#7d8995", "#c0c9ce", "#f3f5ef"],
    default: ["#26354b", "#496b83", "#70a3a0", "#d5b77a", "#f3e7cf"]
  };

  function choosePalette(prompt) {
    const p = prompt.toLowerCase();
    for (const [key, words] of Object.entries({
      fire: ["fire", "flame", "lava", "phoenix", "demon", "red", "orange"],
      ice: ["ice", "frost", "snow", "winter", "blue", "crystal"],
      nature: ["forest", "nature", "leaf", "druid", "plant", "green"],
      shadow: ["shadow", "dark", "ghost", "void", "night", "black"],
      royal: ["magic", "wizard", "royal", "purple", "mystic", "fairy"],
      gold: ["gold", "desert", "sand", "knight", "sun", "yellow"],
      ocean: ["ocean", "water", "sea", "aqua", "pirate", "teal"],
      pink: ["pink", "love", "cute", "cherry", "rose"],
      mono: ["monochrome", "grayscale", "grey", "gray"]
    })) if (words.some(word => p.includes(word))) return palettes[key];
    const match = p.match(/#([0-9a-f]{6})/i);
    return match ? [ "#202733", "#" + match[1], "#8ba7b8", "#d9d0b8", "#ffffff" ] : palettes.default;
  }

  function inferAction(prompt) {
    const p = String(prompt || '').toLowerCase();
    for (const action of ['running','walking','jumping','flying','attacking','waving','dancing','idle']) {
      if (p.includes(action)) return action;
    }
    return 'walking';
  }

  function generateAnimation(options) {
    const count = clamp(Number(options.frames) || 4, 2, 60);
    return Array.from({ length: count }, (_, frame) => generate({ ...options, frame, frameCount: count }));
  }

  function generate(options) {
    const prompt = String(options.prompt || "").trim();
    if (!prompt) throw new Error("Describe the character or creature you want to create.");
    const width = clamp(Number(options.width) || 64, 16, 128);
    const height = clamp(Number(options.height) || 64, 16, 128);
    const frame = Math.max(0, Number(options.frame) || 0);
    const seed = (Number(options.seed) || hash(prompt)) >>> 0;
    const rnd = random(seed);
    const p = prompt.toLowerCase();
    const palette = choosePalette(prompt);
    const [outline, dark, mid, light, shine] = palette;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const unit = Math.max(1, Math.floor(Math.min(width, height) / 32));
    const ox = Math.floor((width - 32 * unit) / 2);
    const oy = Math.floor((height - 32 * unit) / 2);
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(ox + x * unit, oy + y * unit, Math.max(unit, w * unit), Math.max(unit, h * unit));
    };
    const ellipse = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(ox + (x + w / 2) * unit, oy + (y + h / 2) * unit, w * unit / 2, h * unit / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const humanoid = !/(dragon|wolf|fox|cat|dog|bird|slime|blob|snake|fish|monster|creature|robot|golem)/.test(p);
    const robot = /robot|android|cyborg|mech/.test(p);
    const slime = /slime|blob|ghost|spirit/.test(p);
    const animal = /dragon|wolf|fox|cat|dog|bird|fish|snake|monster|creature/.test(p);
    const hasWings = /wing|angel|demon|fairy|dragon|bird/.test(p);
    const hasCape = /cape|cloak|wizard|knight|hero|vampire/.test(p);
    const hasHat = /hat|wizard|witch|mage|cowboy/.test(p);
    const hasArmor = /armor|armour|knight|warrior|soldier/.test(p);
    const hasWeapon = /sword|staff|bow|spear|weapon|blade/.test(p);
    const hasHorns = /horn|demon|devil|dragon|ram/.test(p);
    const hasTail = /tail|fox|cat|wolf|dragon|lizard/.test(p);
    const hasGlasses = /glasses|scientist|nerd/.test(p);
    // Deterministic poses preserve identity, palette and proportions across frames.
    const action = String(options.action || inferAction(prompt)).toLowerCase();
    const frameCount = Math.max(2, Number(options.frameCount) || 4);
    const phase = (frame % frameCount) / frameCount;
    const wave = Math.sin(phase * Math.PI * 2);
    const step = Math.round(wave * (action === 'running' ? 3 : 2));
    const bob = action === 'jumping' ? -Math.max(0, Math.round(wave * 3 - 1)) : Math.round(wave * (action === 'running' ? 2 : 1));
    const armSwing = action === 'waving' ? (frame % 2 ? -3 : 0) : action === 'attacking' ? (phase < .5 ? 3 : -1) : Math.round(wave * (action === 'running' ? 3 : 1));
    const leftLeg = action === 'walking' || action === 'running' ? step : 0;
    const rightLeg = -leftLeg;
    const lean = action === 'running' ? 1 : 0;

    // Ground shadow and silhouette.
    ellipse(8, 28, 16, 2, "#111923");
    if (hasWings) {
      rect(4, 12 + bob, 5, 2, outline); rect(2, 10 + bob, 4, 3, dark);
      rect(23, 12 + bob, 5, 2, outline); rect(26, 10 + bob, 4, 3, dark);
      rect(4, 14 + bob, 4, 2, mid); rect(24, 14 + bob, 4, 2, mid);
    }
    if (hasCape) {
      rect(10, 13 + bob, 12, 12, outline); rect(11, 14 + bob, 10, 10, dark);
      rect(12, 22 + bob, 8, 2, mid);
    }

    if (slime) {
      ellipse(8, 13 + bob, 16, 14, outline);
      ellipse(9, 13 + bob, 14, 12, mid);
      rect(12, 22 + bob, 8, 2, dark);
    } else if (animal) {
      ellipse(7, 15 + bob, 18, 10, outline);
      ellipse(8, 15 + bob, 16, 8, mid);
      ellipse(18, 11 + bob, 9, 8, outline);
      ellipse(19, 12 + bob, 7, 6, light);
      if (/wolf|fox|cat|dog/.test(p)) {
        rect(19, 8 + bob, 2, 5, outline); rect(24, 8 + bob, 2, 5, outline);
      }
      if (/dragon/.test(p)) {
        rect(24, 14 + bob, 6, 2, outline); rect(27, 16 + bob, 3, 2, dark);
      }
      rect(10, 22 + bob, 3, 5, outline); rect(20, 22 + bob, 3, 5, outline);
      rect(9, 26 + bob, 5, 2, dark); rect(19, 26 + bob, 5, 2, dark);
    } else {
      // Legs, torso, arms, head.
      rect(12 - lean, 21 + bob + leftLeg, 3, 7, outline); rect(17 - lean, 21 + bob + rightLeg, 3, 7, outline);
      rect(12 - lean, 22 + bob + leftLeg, 2, 5, dark); rect(17 - lean, 22 + bob + rightLeg, 2, 5, dark);
      rect(10 - lean, 27 + bob + leftLeg, 5, 2, outline); rect(16 - lean, 27 + bob + rightLeg, 5, 2, outline);
      rect(10, 13 + bob, 12, 10, outline);
      rect(11, 14 + bob, 10, 8, hasArmor ? mid : dark);
      rect(8 - lean, 14 + bob + armSwing, 3, 8, outline);
      rect(21 - lean, 14 + bob - armSwing, 3, 8, outline);
      rect(8 - lean, 20 + bob + armSwing, 3, 3, mid);
      rect(21 - lean, 20 + bob - armSwing, 3, 3, mid);
      rect(12, 4 + bob, 8, 9, outline);
      rect(13, 5 + bob, 6, 7, robot ? mid : light);
      if (hasArmor || robot) {
        rect(10, 13 + bob, 12, 3, light);
        rect(11, 17 + bob, 10, 2, dark);
        rect(12, 21 + bob, 8, 2, light);
      }
      if (hasHat) {
        rect(11, 4 + bob, 10, 2, outline); rect(13, 1 + bob, 6, 4, dark);
        rect(14, 2 + bob, 4, 2, mid);
      }
      if (hasHorns) {
        rect(11, 3 + bob, 2, 4, outline); rect(19, 3 + bob, 2, 4, outline);
      }
      if (hasGlasses) {
        rect(13, 8 + bob, 3, 2, outline); rect(17, 8 + bob, 3, 2, outline);
      }
      if (hasWeapon) {
        rect(25, 8 + bob, 2, 17, shine); rect(24, 12 + bob, 4, 2, outline);
        rect(24, 24 + bob, 4, 2, dark);
      }
    }

    if (hasTail) {
      rect(5, 19 + bob, 3, 2, outline); rect(3, 17 + bob, 3, 3, mid);
      rect(2, 16 + bob, 2, 2, light);
    }
    if (robot) {
      rect(14, 7 + bob, 1, 2, shine); rect(17, 7 + bob, 1, 2, shine);
      rect(14, 10 + bob, 4, 1, outline);
    } else {
      rect(14, 8 + bob, 1, 1, outline); rect(17, 8 + bob, 1, 1, outline);
      rect(15, 10 + bob, 2, 1, dark);
    }

    // Small prompt-driven accessories, highlights and pixel texture.
    const accessories = [
      /star|cosmic|space/.test(p), /flower|nature|druid/.test(p),
      /fire|flame|phoenix/.test(p), /ice|frost|crystal/.test(p)
    ];
    if (accessories[0]) { rect(5, 5, 2, 2, shine); rect(25, 4, 1, 1, shine); }
    if (accessories[1]) { rect(22, 5, 2, 2, light); rect(23, 4, 1, 1, shine); }
    if (accessories[2]) { rect(7, 9, 2, 3, light); rect(23, 8, 2, 3, shine); }
    if (accessories[3]) { rect(7, 8, 2, 3, shine); rect(23, 8, 2, 3, light); }
    if (rnd() > .35) rect(12, 15 + bob, 2, 1, light);
    if (rnd() > .5) rect(18, 18 + bob, 2, 1, shine);

    // Transparent background; preserve crisp nearest-neighbour pixels.
    return canvas.toDataURL("image/png");
  }

  function init() {
    const button = $("localPixelGenerateBtn");
    if (!button) return;
    button.addEventListener("click", () => {
      const prompt = $("localPixelPrompt").value.trim();
      const width = Number($("localPixelWidth").value) || 64;
      const height = Number($("localPixelHeight").value) || 64;
      const seed = Number($("localPixelSeed").value) || hash(prompt);
      try {
        const data = generate({ prompt, width, height, seed });
        window.AIArtEngine.loadLocalImage(data);
        const frames = Math.max(2, Math.min(60, Number($("localPixelFrames").value) || 4));
        const makeFrames = $("localPixelAnimate").checked;
        if (makeFrames) {
          const sequence = Array.from({ length: frames }, (_, i) =>
            generate({ prompt, width, height, seed, frame: i })
          );
          window.AIArtEngine.loadLocalFrames(sequence);
        }
        $("localPixelSeed").value = String(seed);
        $("localPixelStatus").textContent = makeFrames
          ? "Created " + frames + " local frames. No API request was made."
          : "Created a local pixel-art sprite. No API request was made.";
      } catch (error) {
        $("localPixelStatus").textContent = error.message || "Could not generate this sprite.";
      }
    });
    $("localPixelAnimationBtn")?.addEventListener("click", () => {
      const prompt = $("localPixelPrompt").value.trim();
      const width = Number($("localPixelWidth").value) || 64;
      const height = Number($("localPixelHeight").value) || 64;
      const seed = Number($("localPixelSeed").value) || hash(prompt);
      const frames = Math.max(2, Math.min(60, Number($("localPixelFrames").value) || 4));
      const action = $("localPixelAction")?.value || inferAction(prompt);
      try {
        const sequence = generateAnimation({ prompt, width, height, seed, action, frames });
        window.AIArtEngine.loadLocalFrames(sequence);
        $("localPixelAnimate").checked = true;
        $("localPixelStatus").textContent = "Generated " + frames + " " + action + " frames locally. No API, account or credits used.";
      } catch (error) {
        $("localPixelStatus").textContent = error.message || "Could not generate animation.";
      }
    });
    $("localPixelVariationBtn").addEventListener("click", () => {
      const prompt = $("localPixelPrompt").value.trim();
      $("localPixelSeed").value = String((Number($("localPixelSeed").value) || hash(prompt)) + 1);
      button.click();
    });
  }

  window.LocalPixelAI = { generate, generateAnimation, inferAction };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();