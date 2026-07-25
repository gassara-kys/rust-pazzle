export function createSoundPlayer() {
  let context;
  let output;
  let enabled = localStorage.getItem("hex-drift-sound") !== "off";

  function prepare() {
    if (!enabled) return null;
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;

    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = 0.12;
      output.connect(context.destination);
    }
    if (context.state === "suspended") void context.resume();
    return context;
  }

  function tone(frequency, duration, options = {}) {
    const audio = prepare();
    if (!audio) return;

    const start = audio.currentTime + (options.delay ?? 0);
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = options.type ?? "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(
      options.endFrequency ?? frequency,
      start + duration,
    );
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(options.volume ?? 0.65, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(output);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  return {
    get enabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      localStorage.setItem("hex-drift-sound", enabled ? "on" : "off");
      if (enabled) tone(520, 0.08, { endFrequency: 700, volume: 0.35 });
      return enabled;
    },
    roll(step) {
      tone(280 + (step % 3) * 38, 0.09, {
        endFrequency: 210 + (step % 3) * 30,
        type: "triangle",
        volume: 0.3,
      });
    },
    blocked() {
      tone(150, 0.22, { endFrequency: 72, type: "square", volume: 0.28 });
      tone(110, 0.18, { delay: 0.06, endFrequency: 62, type: "sawtooth", volume: 0.2 });
    },
    exit() {
      tone(520, 0.13, { endFrequency: 660, volume: 0.32 });
      tone(780, 0.18, { delay: 0.08, endFrequency: 980, volume: 0.28 });
    },
    clear() {
      [523, 659, 784, 1047].forEach((frequency, index) => {
        tone(frequency, 0.3, { delay: index * 0.09, volume: 0.24 });
      });
    },
  };
}
