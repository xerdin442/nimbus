import type { Tone } from './tickets';

let audio: AudioContext | undefined;

/** Each tone's notes, in Hz: up for yes, low and flat for no. */
const NOTES: Record<Tone, number[]> = {
  go: [880, 1320],
  wait: [520, 520],
  stop: [196, 147],
};
const NOTE_S = 0.13;

/** A sound and a buzz, so staff can keep their eyes on people. Not every device can do both. */
export const signal = (tone: Tone) => {
  navigator.vibrate?.(tone === 'go' ? 70 : [140, 70, 140]);
  audio ??= new AudioContext();
  // Browsers keep sound off until the page has been tapped.
  void audio.resume();
  NOTES[tone].forEach((frequency, index) => {
    const start = audio!.currentTime + index * NOTE_S;
    const note = new OscillatorNode(audio!, {
      type: tone === 'stop' ? 'sawtooth' : 'sine',
      frequency,
    });
    const volume = new GainNode(audio!, { gain: 0.2 });
    volume.gain.setValueAtTime(0.2, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + NOTE_S * 1.6);
    note.connect(volume).connect(audio!.destination);
    note.start(start);
    note.stop(start + NOTE_S * 1.6);
  });
};
