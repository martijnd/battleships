import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Sound } from "./sfx";

// Tests run in Node, which has no Web Audio: a fake records what gets started.
let started = 0;
const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
});
const node = () => ({ connect: vi.fn() });
class FakeAudioContext {
  currentTime = 0;
  sampleRate = 8000;
  state = "running";
  destination = {};
  resume = vi.fn();
  createGain = () => ({ ...node(), gain: param() });
  createOscillator = () => ({ ...node(), type: "", frequency: param(), start: () => started++, stop: vi.fn() });
  createBiquadFilter = () => ({ ...node(), type: "", frequency: param(), Q: param() });
  createWaveShaper = () => ({ ...node(), curve: null, oversample: "none" });
  createConvolver = () => ({ ...node(), buffer: null });
  createDynamicsCompressor = () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  createBufferSource = () => ({ ...node(), buffer: null, loop: false, start: () => started++, stop: vi.fn() });
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
}

let sfx: typeof import("./sfx");

beforeAll(async () => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("AudioContext", FakeAudioContext);
  sfx = await import("./sfx");
});

const ALL: Sound[] = ["launch", "miss", "hit", "sink", "place", "pick", "turn", "win", "lose"];

describe("sound effects", () => {
  it("stays silent until the player has interacted with the page", () => {
    started = 0;
    sfx.play("hit");
    expect(started).toBe(0);
  });

  it("builds every sound once audio is unlocked by a tap", () => {
    window.dispatchEvent(new Event("pointerdown"));
    for (const sound of ALL) {
      started = 0;
      expect(() => sfx.play(sound)).not.toThrow();
      expect(started, sound).toBeGreaterThan(0);
    }
  });

  it("plays nothing while muted", () => {
    sfx.muted.value = true;
    started = 0;
    for (const sound of ALL) sfx.play(sound);
    expect(started).toBe(0);
    sfx.muted.value = false;
  });
});
