const SOUND_KEY = 'ssap.sound.v1';

export type SoundName =
  | 'draw'
  | 'duo'
  | 'crab'
  | 'boat'
  | 'fish'
  | 'shark'
  | 'mermaid'
  | 'declare'
  | 'turn'
  | 'steal';

export function readSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === '1';
  } catch (error) {
    return false;
  }
}

export function writeSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch (error) {
    // 隐私模式下不可写时忽略
  }
}

let audioContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (!audioContext) {
    const Ctor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    audioContext = new Ctor();
  }
  return audioContext;
}

function tone(
  context: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function paperNoise(context: AudioContext, start: number, duration: number, volume: number) {
  const length = Math.floor(context.sampleRate * duration);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    data[index] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  filter.Q.value = 0.7;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  source.start(start);
  source.stop(start + duration + 0.01);
}

export function playSound(name: SoundName): void {
  if (!readSoundEnabled()) {
    return;
  }
  let context: AudioContext | null = null;
  try {
    context = getContext();
  } catch (error) {
    return;
  }
  if (!context) {
    return;
  }
  void context.resume().catch(() => undefined);
  const start = context.currentTime + 0.01;
  try {
    if (name === 'draw') {
      paperNoise(context, start, 0.09, 0.035);
      tone(context, 420, start + 0.02, 0.08, 0.025, 'triangle');
    } else if (name === 'duo') {
      tone(context, 262, start, 0.09, 0.045, 'triangle');
      tone(context, 330, start + 0.07, 0.11, 0.04, 'triangle');
    } else if (name === 'crab') {
      paperNoise(context, start, 0.045, 0.045);
      tone(context, 190, start, 0.07, 0.05, 'square');
      tone(context, 280, start + 0.055, 0.08, 0.035, 'triangle');
    } else if (name === 'boat') {
      paperNoise(context, start, 0.12, 0.035);
      tone(context, 196, start, 0.12, 0.04, 'triangle');
      tone(context, 294, start + 0.09, 0.16, 0.035, 'triangle');
    } else if (name === 'fish') {
      tone(context, 523, start, 0.06, 0.03, 'sine');
      tone(context, 784, start + 0.055, 0.08, 0.03, 'sine');
      tone(context, 1046, start + 0.12, 0.1, 0.025, 'sine');
    } else if (name === 'shark') {
      paperNoise(context, start, 0.08, 0.045);
      tone(context, 110, start, 0.12, 0.055, 'sawtooth');
      tone(context, 82, start + 0.09, 0.18, 0.04, 'triangle');
    } else if (name === 'mermaid') {
      tone(context, 523, start, 0.12, 0.03, 'sine');
      tone(context, 659, start + 0.07, 0.14, 0.03, 'sine');
      tone(context, 784, start + 0.14, 0.16, 0.028, 'sine');
      tone(context, 1046, start + 0.23, 0.22, 0.025, 'sine');
    } else if (name === 'declare') {
      paperNoise(context, start, 0.06, 0.04);
      tone(context, 110, start, 0.18, 0.055, 'sine');
      tone(context, 180, start + 0.01, 0.12, 0.025, 'triangle');
    } else if (name === 'steal') {
      paperNoise(context, start, 0.12, 0.04);
      tone(context, 330, start, 0.09, 0.03, 'triangle');
      tone(context, 220, start + 0.06, 0.12, 0.028, 'triangle');
    } else {
      tone(context, 523, start, 0.13, 0.035, 'sine');
      tone(context, 659, start + 0.1, 0.18, 0.03, 'sine');
    }
  } catch (error) {
    // 音效失败不影响游戏
  }
}