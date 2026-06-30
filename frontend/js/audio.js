import * as Tone from 'tone';

export class AudioEngine {
  constructor() {
    this.synth = null;
    this.isOffline = false;
    this.noteSequence = [];
    this.currentIndex = 0;
    this.currentPreset = 'piano';
    this.context = Tone.getContext();
  }

  async init(offlineContext = null) {
    if (offlineContext) {
      Tone.setContext(offlineContext);
      this.context = offlineContext;
      this.isOffline = true;
    } else {
      Tone.setContext(new Tone.Context());
      this.context = Tone.getContext();
      await Tone.start();
    }

    this.setPreset(this.currentPreset);
  }

  setPreset(preset) {
    this.currentPreset = preset;

    if (this.synth) {
      this.synth.dispose();
    }

    switch (preset) {
      case 'piano':
        this.synth = new Tone.FMSynth({
          harmonicity: 8,
          modulationIndex: 2,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.001, decay: 2, sustain: 0.1, release: 2 },
          modulation: { type: 'square' },
          modulationEnvelope: {
            attack: 0.002,
            decay: 0.2,
            sustain: 0,
            release: 0.2,
          },
        }).toDestination();
        break;

      case 'xylophone':
        this.synth = new Tone.AMSynth({
          harmonicity: 2.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.1 },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.001,
            decay: 0.2,
            sustain: 0,
            release: 0.1,
          },
        }).toDestination();
        break;

      case 'musicbox':
        this.synth = new Tone.Synth({
          oscillator: { type: 'sine' },
          envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 3 },
        }).toDestination();
        // Shift notes up 2 octaves usually for music box feel
        break;

      case '8bit': {
        this.synth = new Tone.Synth({
          oscillator: { type: 'square' },
          envelope: { attack: 0.001, decay: 0.2, sustain: 0.1, release: 0.1 },
        }).toDestination();
        // Add vibrato
        const vibrato = new Tone.Vibrato(5, 0.1).toDestination();
        this.synth.connect(vibrato);
        break;
      }

      case 'guitar':
        // Karplus-Strong string modeling using PluckSynth
        this.synth = new Tone.PluckSynth({
          attackNoise: 1,
          dampening: 4000,
          resonance: 0.95,
        }).toDestination();
        break;

      default:
        this.synth = new Tone.Synth().toDestination();
    }
  }

  loadSequence(sequence) {
    this.noteSequence = sequence;
    this.currentIndex = 0;
  }

  triggerNote(time = null) {
    if (!this.synth || this.noteSequence.length === 0) return;

    const note = this.noteSequence[this.currentIndex];

    let pitch = note.name;
    if (this.currentPreset === 'musicbox') {
      // Very naive octave up
      const pClass = pitch.slice(0, -1);
      const oct = parseInt(pitch.slice(-1));
      pitch = `${pClass}${Math.min(8, oct + 2)}`;
    }

    if (this.isOffline && time !== null) {
      this.synth.triggerAttackRelease(pitch, '8n', time);
    } else {
      this.synth.triggerAttackRelease(pitch, '8n');
    }

    this.currentIndex = (this.currentIndex + 1) % this.noteSequence.length;
    return this.currentIndex;
  }
}

// Preset melodies export mapping to json formats expected from backend
export const BuiltInMelodies = {
  fur_elise: [
    { name: 'E5' },
    { name: 'D#5' },
    { name: 'E5' },
    { name: 'D#5' },
    { name: 'E5' },
    { name: 'B4' },
    { name: 'D5' },
    { name: 'C5' },
    { name: 'A4' },
  ],
  canon_in_d: [
    { name: 'D5' },
    { name: 'C#5' },
    { name: 'B4' },
    { name: 'A4' },
    { name: 'G4' },
    { name: 'F#4' },
    { name: 'G4' },
    { name: 'A4' },
  ],
  danse_macabre: [
    { name: 'D4' },
    { name: 'G4' },
    { name: 'G4' },
    { name: 'Bb4' },
    { name: 'Bb4' },
    { name: 'A4' },
    { name: 'G4' },
    { name: 'F#4' },
  ],
  turkish_march: [
    { name: 'B4' },
    { name: 'A4' },
    { name: 'G#4' },
    { name: 'A4' },
    { name: 'C5' },
    { name: 'D5' },
    { name: 'C5' },
    { name: 'B4' },
    { name: 'C5' },
    { name: 'E5' },
  ],
  coffin_dance: [
    { name: 'F4' },
    { name: 'F4' },
    { name: 'C5' },
    { name: 'Bb4' },
    { name: 'Ab4' },
    { name: 'G4' },
    { name: 'G4' },
    { name: 'G4' },
  ],
  winter: [
    { name: 'F5' },
    { name: 'E5' },
    { name: 'F5' },
    { name: 'D5' },
    { name: 'F5' },
    { name: 'E5' },
    { name: 'F5' },
    { name: 'D5' },
  ],
};
