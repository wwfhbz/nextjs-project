// Original, loop-length masters. Load only after the browser accepts a user gesture.
export const tracks = {
  menu: { title: "晚霞始发", url: "/music/sunset.mp3", seconds: 60 },
  drive: { title: "穿城微风", url: "/music/across-town.mp3", seconds: 32 * 4 * 60 / 112 },
};

export function createMusic(ctx, report = () => {}) {
  const mix = ctx.createGain();
  mix.connect(ctx.destination);
  let live, pending, decoded, failed, volume = 0;
  const fading = new Set();
  const positions = { menu: 0, drive: 0 };
  // Keep compressed data across trips. Only the current cue needs a decoded buffer.
  const files = new Map(), loading = new Map();
  async function load(key) {
    let bytes = files.get(key);
    if (!bytes) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(tracks[key].url, {signal: controller.signal});
        if (!response.ok) throw new Error("Music unavailable");
        bytes = await response.arrayBuffer();
        files.set(key, bytes);
      } finally { clearTimeout(timeout); }
    }
    // Some WebViews leave the audio decoder pending after a device change.
    let timer;
    try {
      return await Promise.race([
        ctx.decodeAudioData(bytes.slice(0)),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Music decode timed out")), 10000);
        }),
      ]);
    } finally { clearTimeout(timer); }
  }
  function getBuffer(key) {
    if (decoded?.key === key) return Promise.resolve(decoded.buffer);
    if (!loading.has(key)) {
      loading.set(key, load(key).catch(error => {
        files.delete(key);
        throw error;
      }).finally(() => loading.delete(key)));
    }
    return loading.get(key);
  }

  function stop(time) {
    // A second switch, pause or mute also silences the tail of the last crossfade.
    for (const item of fading) {
      item.channel.disconnect();
      item.source.stop();
    }
    fading.clear();
    if (!live) return;
    const { key, source, channel, began } = live;
    positions[key] = (ctx.currentTime - began) % source.loopEnd;
    fading.add(live);
    live = null;
    if (ctx.state !== "running") channel.disconnect();
    channel.gain.setTargetAtTime(0, ctx.currentTime, time);
    source.stop(ctx.currentTime + time * 6);
  }

  function apply(key, level, retry = false) {
    volume = level;
    if (failed && (key !== failed || retry)) {
      failed = null;
      report(null);
    }
    if (!key || !level) {
      pending = null;
      stop(0.012);
      return;
    }
    if (failed === key) return;
    if (live?.key === key) {
      pending = null;
      live.channel.gain.setTargetAtTime(level, ctx.currentTime, 0.045);
      return;
    }
    if (pending?.key === key) return;
    const request = pending = { key };
    getBuffer(key).then(buffer => {
      if (request !== pending || ctx.state === "closed") return;
      const channel = ctx.createGain();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = Math.min(tracks[key].seconds, buffer.duration);
      source.connect(channel);
      channel.connect(mix);
      channel.gain.value = 0;
      const now = ctx.currentTime;
      const item = { key, source, channel, began: now - positions[key] };
      source.onended = () => {
        fading.delete(item);
        source.disconnect();
        channel.disconnect();
      };
      source.start(now, positions[key]);
      channel.gain.setTargetAtTime(volume, now, 0.16);
      stop(0.12);
      live = item;
      decoded = { key, buffer };
      pending = null;
    }).catch(() => {
      // Music is optional. A missing file must never interrupt controls or announcements.
      if (request === pending) {
        pending = null;
        stop(0.06);
        failed = key;
        report(key);
      }
    });
  }

  // Bound the hold even on devices that never deliver a speech completion event.
  let voice, speechUntil = 0, alertUntil = 0;
  function balance() {
    const now = ctx.currentTime;
    const until = Math.max(speechUntil, alertUntil);
    mix.gain.cancelScheduledValues(now);
    if (until > now) mix.gain.setTargetAtTime(0.28, now, 0.035);
    mix.gain.setTargetAtTime(1, Math.max(now, until), 0.24);
  }
  return {
    apply,
    duck(seconds) { alertUntil = ctx.currentTime + seconds; balance(); },
    startSpeech(id, seconds) {
      voice = id;
      speechUntil = ctx.currentTime + seconds;
      balance();
    },
    endSpeech(id) {
      if (!voice || (id && id !== voice)) return;
      voice = null;
      speechUntil = 0;
      balance();
    },
  };
}
