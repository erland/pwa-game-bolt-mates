/** The web version's sound effects: the same files as the tvOS app uses. */
import type { Sound } from './core/sounds';

const urls = import.meta.glob<string>('../tvos/BoltMates/Sound/*.wav', { eager: true, query: '?url', import: 'default' });

let context: AudioContext | undefined;
const buffers = new Map<Sound, AudioBuffer>();
/** The latest source of each sound, so that it can be cut short. */
const playing = new Map<Sound, AudioBufferSourceNode>();
let enabled = true;

/** Browsers only let a page make sound after the player has done something, so this waits for that. */
export function unlockAudio(): void {
  if (!context) {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    const created = (context = new Context());
    for (const [path, url] of Object.entries(urls)) {
      const name = path.slice(path.lastIndexOf('/') + 1, -'.wav'.length) as Sound;
      fetch(url)
        .then((response) => response.arrayBuffer())
        .then((data) => created.decodeAudioData(data))
        .then((buffer) => buffers.set(name, buffer))
        .catch(() => {
          /* the game works without sound */
        });
    }
  }
  if (context.state === 'suspended') void context.resume();
}

export function play(name: Sound, from = 0): void {
  const buffer = buffers.get(name);
  if (!enabled || !context || !buffer) return;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start(0, from);
  playing.set(name, source);
}

export function stop(name?: Sound): void {
  for (const [sound, source] of playing) {
    if (name && sound !== name) continue;
    source.stop();
    playing.delete(sound);
  }
}

export function setSoundEnabled(value: boolean): void {
  enabled = value;
  if (!value) stop();
}
