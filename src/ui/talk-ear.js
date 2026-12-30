// The ear of talk to type (Dec 30, 2026): runs beside the page's own work and hands the microphone's sound on in pieces of 60 ms (960 samples
// at 16 kHz), so a busy window never makes a hole in a word. src/ui/talk.js loads it.
class TalkEar extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(960); this.n = 0; }
  process(inputs) {
    const c = inputs[0] && inputs[0][0]; if (!c) return true;
    for (let i = 0; i < c.length; i += 1) { this.piece[this.n] = c[i]; this.n += 1; if (this.n === 960) { this.port.postMessage(this.piece, [this.piece.buffer]); this.piece = new Float32Array(960); this.n = 0; } }
    return true;
  }
}
registerProcessor('talk-ear', TalkEar);
