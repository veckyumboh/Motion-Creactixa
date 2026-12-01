/**
 * MotionKit — deterministic browser-side timeline & animation helper.
 * Works identically during headless Playwright frame capture and live ?preview=1 playback.
 */
(function () {
  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (b === a ? 1 : clamp((v - a) / (b - a), 0, 1));
  const remap = (inA, inB, outA, outB, v, easeFn = (x) => x) =>
    lerp(outA, outB, easeFn(invLerp(inA, inB, v)));
  const progress = (t, start, end, easeFn = (x) => x) =>
    easeFn(invLerp(start, end, t));

  const ease = {
    linear: (x) => x,
    inQuad: (x) => x * x,
    outQuad: (x) => 1 - (1 - x) * (1 - x),
    inOutQuad: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
    outCubic: (x) => 1 - Math.pow(1 - x, 3),
    inCubic: (x) => x * x * x,
    inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
    outQuart: (x) => 1 - Math.pow(1 - x, 4),
    outQuint: (x) => 1 - Math.pow(1 - x, 5),
    outExpo: (x) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x)),
    outBack: (x) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    },
    spring: (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      return 1 - Math.exp(-7.5 * x) * Math.cos(10.5 * x);
    }
  };

  function stagger(t, start, dur, index, gap = 0.12, easeFn = ease.outCubic) {
    const s = start + index * gap;
    return progress(t, s, s + dur, easeFn);
  }

  /**
   * Computes smooth enter/exit opacity & vertical motion for a scene synced to SRT timestamps.
   */
  function sceneState(t, scene, opts = {}) {
    if (!scene) {
      return { active: false, localT: 0, p: 0, enter: 0, exit: 0, opacity: 0, y: 0 };
    }
    const fadeIn = opts.fadeIn ?? 0.3;
    const fadeOut = opts.fadeOut ?? 0.28;
    const isFirst = opts.isFirst ?? false;
    const isLast = opts.isLast ?? false;

    const start = scene.start;
    const end = scene.end;
    const active = t >= start - 0.001 && (isLast ? t <= end + 0.05 : t < end - 0.0001);

    if (!active) {
      return { active: false, localT: 0, p: 0, enter: 0, exit: 0, opacity: 0, y: 0 };
    }

    const localT = Math.max(0, t - start);
    const dur = Math.max(0.05, end - start);
    const p = clamp(localT / dur, 0, 1);

    const enter = isFirst && start === 0 ? 1 : progress(localT, 0, fadeIn, ease.outCubic);
    const exit = isLast ? 0 : progress(t, end - fadeOut, end, ease.inCubic);
    const opacity = clamp(enter * (1 - exit), 0, 1);
    const y = lerp(24, 0, enter) - lerp(0, 16, exit);

    return { active: true, localT, dur, p, enter, exit, opacity, y };
  }

  function setEl(el, props = {}) {
    if (!el) return;
    if (props.opacity !== undefined) {
      el.style.opacity = String(clamp(props.opacity, 0, 1));
    }
    const parts = [];
    if (props.x !== undefined || props.y !== undefined) {
      parts.push(`translate3d(${(props.x ?? 0).toFixed(2)}px, ${(props.y ?? 0).toFixed(2)}px, 0)`);
    }
    if (props.scale !== undefined) {
      parts.push(`scale(${props.scale.toFixed(4)})`);
    }
    if (props.rotate !== undefined) {
      parts.push(`rotate(${props.rotate.toFixed(2)}deg)`);
    }
    if (parts.length > 0) {
      el.style.transform = parts.join(' ');
    }
  }

  function drawStroke(el, p) {
    if (!el || typeof el.getTotalLength !== 'function') return;
    let len = Number(el.dataset.pathLen);
    if (!len) {
      len = el.getTotalLength();
      el.dataset.pathLen = String(len);
    }
    const clamped = clamp(p, 0, 1);
    el.style.strokeDasharray = `${len.toFixed(2)}`;
    el.style.strokeDashoffset = `${(len * (1 - clamped)).toFixed(2)}`;
  }

  function applyBrand(brand = {}, timeline = {}) {
    const root = document.documentElement;
    if (timeline.width) root.style.setProperty('--stage-w', `${timeline.width}px`);
    if (timeline.height) root.style.setProperty('--stage-h', `${timeline.height}px`);

    const colors = brand.colors || {};
    const map = {
      primary: '--brand-primary',
      primarySoft: '--brand-primary-soft',
      accent: '--brand-accent',
      accentSoft: '--brand-accent-soft',
      success: '--brand-success',
      successSoft: '--brand-success-soft',
      danger: '--brand-danger',
      dangerSoft: '--brand-danger-soft',
      background: '--brand-bg',
      surface: '--brand-surface',
      text: '--brand-text',
      muted: '--brand-muted',
      border: '--brand-border'
    };
    for (const [k, cssVar] of Object.entries(map)) {
      if (colors[k]) root.style.setProperty(cssVar, colors[k]);
    }
    if (brand.typography?.bodyFont) {
      root.style.setProperty('--font-sans', brand.typography.bodyFont);
    } else if (brand.fontFamily) {
      root.style.setProperty('--font-sans', brand.fontFamily);
    }
    if (brand.typography?.headingFont) {
      root.style.setProperty('--font-heading', brand.typography.headingFont);
    }
    if (brand.motionDna?.cornerRadius) {
      root.style.setProperty('--brand-radius', brand.motionDna.cornerRadius);
    }
    if (brand.logo?.url) {
      document.querySelectorAll('[data-brand-logo]').forEach((node) => {
        node.innerHTML = `<img src="${brand.logo.url}" alt="${brand.name || 'Logo'}" style="width:100%;height:100%;object-fit:contain;" />`;
      });
    }

    if (brand.name) {
      document.querySelectorAll('[data-brand-name]').forEach((node) => {
        node.textContent = brand.name;
      });
    }
    if (brand.tagline) {
      document.querySelectorAll('[data-brand-tagline]').forEach((node) => {
        node.textContent = brand.tagline;
      });
    }
  }

  function findActiveCue(t, cues = []) {
    return cues.find((c) => t >= c.start && t <= c.end) || null;
  }

  function findActiveScene(t, scenes = []) {
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      const isLast = i === scenes.length - 1;
      if (t >= s.start - 0.001 && (isLast ? t <= s.end + 0.05 : t < s.end - 0.0001)) {
        return { scene: s, index: i };
      }
    }
    return { scene: null, index: -1 };
  }

  function detectSlugFromLocation() {
    const match = window.location.pathname.match(/\/projects\/([^/]+)\//);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
  }

  function mountPreviewHud(motionApi, bundle) {
    const stage = document.querySelector('.stage');
    if (!stage) return;

    document.body.classList.add('preview-mode');

    const viewport = document.createElement('div');
    viewport.id = '__preview-viewport';
    stage.parentNode.insertBefore(viewport, stage);
    viewport.appendChild(stage);

    const captionEl = document.createElement('div');
    captionEl.id = '__preview-caption';
    stage.appendChild(captionEl);

    const fitStage = () => {
      const availW = window.innerWidth - 32;
      const availH = window.innerHeight - 134;
      const scale = Math.min(availW / motionApi.width, availH / motionApi.height, 1);
      stage.style.transform = `scale(${scale.toFixed(4)})`;
    };
    fitStage();
    window.addEventListener('resize', fitStage);

    const hud = document.createElement('div');
    hud.id = '__preview-hud';
    hud.innerHTML = `
      <div class="hud-row">
        <button id="hud-play">Play</button>
        <button id="hud-prev">-1f</button>
        <button id="hud-next">+1f</button>
        <button id="hud-srt" class="active">SRT Overlay</button>
        <input id="hud-slider" type="range" min="0" max="${motionApi.totalFrames - 1}" value="0" step="1" />
        <div id="hud-meta" class="hud-meta">00:00.00 / ${formatTime(motionApi.duration)}</div>
      </div>
      <div class="hud-scenes" id="hud-scenes"></div>
    `;
    document.body.appendChild(hud);

    const btnPlay = hud.querySelector('#hud-play');
    const btnPrev = hud.querySelector('#hud-prev');
    const btnNext = hud.querySelector('#hud-next');
    const btnSrt = hud.querySelector('#hud-srt');
    const slider = hud.querySelector('#hud-slider');
    const meta = hud.querySelector('#hud-meta');
    const scenesBar = hud.querySelector('#hud-scenes');

    let currentFrame = 0;
    let playing = false;
    let showSrt = true;
    let lastTs = 0;

    const renderFrame = (frameIdx) => {
      currentFrame = clamp(Math.round(frameIdx), 0, motionApi.totalFrames - 1);
      const t = currentFrame / motionApi.fps;
      motionApi.seek(t, currentFrame);
      slider.value = String(currentFrame);
      const active = findActiveScene(t, bundle.timeline.scenes);
      meta.textContent = `${formatTime(t)} / ${formatTime(motionApi.duration)} | f${currentFrame} | ${active.scene?.id || '-'}`;

      const cue = findActiveCue(t, bundle.srtCues);
      if (showSrt && cue) {
        captionEl.textContent = cue.text;
        captionEl.classList.add('visible');
      } else {
        captionEl.classList.remove('visible');
      }
    };

    for (const s of bundle.timeline.scenes) {
      const b = document.createElement('button');
      b.textContent = `${s.id} (${s.start.toFixed(1)}s)`;
      b.addEventListener('click', () => {
        playing = false;
        btnPlay.textContent = 'Play';
        renderFrame(Math.round((s.start + Math.min(0.6, s.duration * 0.35)) * motionApi.fps));
      });
      scenesBar.appendChild(b);
    }

    const tick = (ts) => {
      if (!playing) return;
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      const next = currentFrame + dt * motionApi.fps;
      if (next >= motionApi.totalFrames - 1) {
        renderFrame(0);
      } else {
        renderFrame(next);
      }
      requestAnimationFrame(tick);
    };

    const togglePlay = () => {
      playing = !playing;
      btnPlay.textContent = playing ? 'Pause' : 'Play';
      lastTs = 0;
      if (playing) requestAnimationFrame(tick);
    };

    btnPlay.addEventListener('click', togglePlay);
    btnPrev.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = 'Play';
      renderFrame(currentFrame - 1);
    });
    btnNext.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = 'Play';
      renderFrame(currentFrame + 1);
    });
    btnSrt.addEventListener('click', () => {
      showSrt = !showSrt;
      btnSrt.classList.toggle('active', showSrt);
      renderFrame(currentFrame);
    });
    slider.addEventListener('input', () => {
      playing = false;
      btnPlay.textContent = 'Play';
      renderFrame(Number(slider.value));
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        playing = false;
        btnPlay.textContent = 'Play';
        renderFrame(currentFrame + (e.shiftKey ? 10 : 1));
      } else if (e.code === 'ArrowLeft') {
        playing = false;
        btnPlay.textContent = 'Play';
        renderFrame(currentFrame - (e.shiftKey ? 10 : 1));
      }
    });

    renderFrame(0);
  }

  /**
   * Initialize a scene.html file against its project bundle & expose window.__MOTION__.
   */
  async function init({ onSetup, onFrame }) {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('project') || detectSlugFromLocation();
    let bundle = window.__INITIAL_BUNDLE__;

    if (!bundle && slug) {
      const res = await fetch(`/__bundle/${encodeURIComponent(slug)}.json`, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Gagal memuat bundle project "${slug}": HTTP ${res.status}`);
      }
      bundle = await res.json();
    }

    if (!bundle) {
      throw new Error('Bundle project tidak ditemukan. Jalankan melalui preview/render/qa script.');
    }

    applyBrand(bundle.brand, bundle.timeline);

    // Ensure QA badge element exists inside .stage
    const stage = document.querySelector('.stage');
    let qaBadge = document.getElementById('__qa-badge');
    if (stage && !qaBadge) {
      qaBadge = document.createElement('div');
      qaBadge.id = '__qa-badge';
      stage.appendChild(qaBadge);
    }

    const sceneById = Object.fromEntries(bundle.timeline.scenes.map((s) => [s.id, s]));
    const ctx = {
      slug: bundle.slug,
      brand: bundle.brand,
      projectConfig: bundle.projectConfig,
      cues: bundle.srtCues,
      timeline: bundle.timeline,
      scenes: bundle.timeline.scenes,
      sceneById,
      kit: window.MotionKit
    };

    if (typeof onSetup === 'function') {
      await onSetup(ctx);
    }

    const progressFill = document.querySelector('.top-progress-fill');

    const motionApi = {
      ready: true,
      slug: bundle.slug,
      width: bundle.timeline.width,
      height: bundle.timeline.height,
      fps: bundle.timeline.fps,
      duration: bundle.timeline.totalDuration,
      totalFrames: bundle.timeline.totalFrames,
      scenes: bundle.timeline.scenes,
      cues: bundle.srtCues,
      setQaBadge(leftText, rightText = '') {
        if (!qaBadge) return;
        if (!leftText) {
          qaBadge.classList.remove('visible');
          return;
        }
        qaBadge.innerHTML = `<span>${leftText}</span><span>${rightText}</span>`;
        qaBadge.classList.add('visible');
      },
      seek(timeSec, frameIndex = 0) {
        const t = clamp(Number(timeSec) || 0, 0, bundle.timeline.totalDuration);
        if (progressFill) {
          const pct = (t / Math.max(0.001, bundle.timeline.totalDuration)) * 100;
          progressFill.style.width = `${pct.toFixed(3)}%`;
        }
        const active = findActiveScene(t, bundle.timeline.scenes);
        const cue = findActiveCue(t, bundle.srtCues);
        onFrame({
          ...ctx,
          t,
          frame: frameIndex,
          totalProgress: t / Math.max(0.001, bundle.timeline.totalDuration),
          activeScene: active.scene,
          activeSceneIndex: active.index,
          activeCue: cue
        });
      }
    };

    window.__MOTION__ = motionApi;
    motionApi.seek(0, 0);

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    if (params.get('preview') === '1') {
      mountPreviewHud(motionApi, bundle);
    }

    return motionApi;
  }

  window.MotionKit = {
    clamp,
    lerp,
    invLerp,
    remap,
    progress,
    ease,
    stagger,
    sceneState,
    setEl,
    drawStroke,
    applyBrand,
    findActiveCue,
    findActiveScene,
    init
  };
})();
