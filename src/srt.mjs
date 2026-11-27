/**
 * Robust SRT parser & automatic scene-timing synchronizer.
 */

const TIME_RE =
  /^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/;
const SCENE_TAG_RE = /^\s*\[scene:([a-zA-Z0-9_-]+)\]\s*/i;

export function hmsToSeconds(h, m, s, ms) {
  const msNorm = String(ms).padEnd(3, '0').slice(0, 3);
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(msNorm) / 1000;
}

export function formatSeconds(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

export function parseSrt(rawContent) {
  if (!rawContent) return [];
  const cleaned = String(rawContent).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const blocks = cleaned.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;

    let timeLineIdx = 0;
    if (!TIME_RE.test(lines[0]) && TIME_RE.test(lines[1])) {
      timeLineIdx = 1;
    }

    const match = lines[timeLineIdx].match(TIME_RE);
    if (!match) continue;

    const start = hmsToSeconds(match[1], match[2], match[3], match[4]);
    const end = hmsToSeconds(match[5], match[6], match[7], match[8]);

    const rawTextLines = lines.slice(timeLineIdx + 1);
    let sceneTag = null;
    if (rawTextLines.length > 0) {
      const tagMatch = rawTextLines[0].match(SCENE_TAG_RE);
      if (tagMatch) {
        sceneTag = tagMatch[1];
        rawTextLines[0] = rawTextLines[0].replace(SCENE_TAG_RE, '');
      }
    }

    const textLines = rawTextLines
      .map((l) => l.replace(/<[^>]+>/g, '').trim())
      .filter(Boolean);

    cues.push({
      index: cues.length + 1,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      duration: Number(Math.max(0, end - start).toFixed(3)),
      text: textLines.join(' '),
      lines: textLines,
      sceneTag
    });
  }

  return cues;
}

/**
 * Synchronizes scene boundaries automatically with SRT cue timestamps.
 *
 * Priority:
 * 1. projectConfig.scenes (each item may specify cueStart/cueEnd 1-based, OR explicit start/end)
 * 2. [scene:id] markers inside SRT cues
 * 3. Fallback: 1 scene per cue
 */
export function buildTimeline(cues, projectConfig = {}) {
  const width = Number(projectConfig.width || 1080);
  const height = Number(projectConfig.height || 1920);
  const fps = Number(projectConfig.fps || 30);
  const tailPaddingSec =
    projectConfig.tailPaddingSec !== undefined ? Number(projectConfig.tailPaddingSec) : 0.6;
  const continuous = projectConfig.continuousScenes !== false;

  const cueMap = new Map(cues.map((c) => [c.index, c]));
  let scenes = [];

  if (Array.isArray(projectConfig.scenes) && projectConfig.scenes.length > 0) {
    scenes = projectConfig.scenes.map((def, idx) => {
      const id = def.id || `scene_${idx + 1}`;
      const label = def.label || id;

      let matchedCues = [];
      if (def.cueStart !== undefined || def.cueEnd !== undefined) {
        const sIdx = Number(def.cueStart ?? def.cueEnd);
        const eIdx = Number(def.cueEnd ?? def.cueStart);
        for (let i = sIdx; i <= eIdx; i++) {
          const c = cueMap.get(i);
          if (c) matchedCues.push(c);
        }
      } else if (def.start !== undefined && def.end !== undefined) {
        matchedCues = cues.filter((c) => c.start >= def.start - 0.01 && c.end <= def.end + 0.01);
      }

      const start =
        def.start !== undefined
          ? Number(def.start)
          : matchedCues.length > 0
            ? matchedCues[0].start
            : 0;
      const end =
        def.end !== undefined
          ? Number(def.end)
          : matchedCues.length > 0
            ? matchedCues[matchedCues.length - 1].end
            : start + 3;

      return {
        id,
        label,
        start: Number(start.toFixed(3)),
        end: Number(end.toFixed(3)),
        duration: Number(Math.max(0.05, end - start).toFixed(3)),
        cueIndexes: matchedCues.map((c) => c.index),
        cues: matchedCues,
        meta: def.meta || {}
      };
    });
  } else if (cues.some((c) => c.sceneTag)) {
    let current = null;
    for (const cue of cues) {
      if (cue.sceneTag && (!current || current.id !== cue.sceneTag)) {
        current = {
          id: cue.sceneTag,
          label: cue.sceneTag,
          start: cue.start,
          end: cue.end,
          cueIndexes: [cue.index],
          cues: [cue],
          meta: {}
        };
        scenes.push(current);
      } else if (current) {
        current.end = Math.max(current.end, cue.end);
        current.cueIndexes.push(cue.index);
        current.cues.push(cue);
      } else {
        current = {
          id: `scene_${scenes.length + 1}`,
          label: `Scene ${scenes.length + 1}`,
          start: cue.start,
          end: cue.end,
          cueIndexes: [cue.index],
          cues: [cue],
          meta: {}
        };
        scenes.push(current);
      }
    }
  } else if (cues.length > 0) {
    scenes = cues.map((cue) => ({
      id: `cue_${cue.index}`,
      label: cue.text.slice(0, 32),
      start: cue.start,
      end: cue.end,
      cueIndexes: [cue.index],
      cues: [cue],
      meta: {}
    }));
  }

  // Ensure continuous handoffs so there are no empty white flashes between spoken SRT pauses.
  if (continuous && scenes.length > 0) {
    if (projectConfig.startAtZero !== false && scenes[0].start > 0 && scenes[0].start < 2.0) {
      scenes[0].start = 0;
    }
    for (let i = 0; i < scenes.length - 1; i++) {
      const nextStart = scenes[i + 1].start;
      if (nextStart > scenes[i].end) {
        scenes[i].end = nextStart;
      }
    }
  }

  const lastEnd = scenes.length > 0
    ? Math.max(...scenes.map((s) => s.end))
    : cues.length > 0
      ? Math.max(...cues.map((c) => c.end))
      : Number(projectConfig.durationSec || 5);

  const totalDuration = Number(
    (projectConfig.durationSec !== undefined
      ? Number(projectConfig.durationSec)
      : lastEnd + tailPaddingSec
    ).toFixed(3)
  );

  if (continuous && scenes.length > 0 && scenes[scenes.length - 1].end < totalDuration) {
    scenes[scenes.length - 1].end = totalDuration;
  }

  for (const s of scenes) {
    s.duration = Number(Math.max(0.05, s.end - s.start).toFixed(3));
  }

  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));

  return {
    width,
    height,
    fps,
    totalDuration,
    totalFrames,
    cueCount: cues.length,
    scenes
  };
}
