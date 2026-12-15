export function createAudio() {
  let ctx = null;
  let master = null;
  let enabled = false;

  function ensure() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      brown = brown * 0.985 + white * 0.015;
      data[i] = brown * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    filter.Q.value = 0.35;
    const gain = ctx.createGain();
    gain.gain.value = 0.22;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  function setEnabled(next) {
    enabled = next;
    if (!enabled) {
      if (master && ctx) master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
      return;
    }
    ensure();
    if (!ctx || !master) return;
    ctx.resume();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 0.45);
  }

  function bubble() {
    if (!enabled || !ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700 + Math.random() * 500;
    filter.Q.value = 4;
    osc.type = 'sine';
    osc.frequency.value = 520 + Math.random() * 640;
    osc.frequency.exponentialRampToValueAtTime(160 + Math.random() * 80, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  }

  return {
    setEnabled,
    bubble,
    get enabled() {
      return enabled;
    },
  };
}
