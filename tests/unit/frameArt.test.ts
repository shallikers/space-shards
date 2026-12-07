import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { FrameArt, type FrameArtSettings, type FrameRider } from '../../src/shell/frame/frameArt';
import { tuning } from '../../src/tuning';

function rider(ring: number): FrameRider {
  return { object: new Object3D(), ring, angle: 0, update: () => undefined, dispose: () => undefined };
}

function settings(riders: FrameRider[], radii: readonly number[] = tuning.frame.rings.radii): FrameArtSettings {
  const { rocks: _rocks, rockColour: _colour, rockDriftSpeed, ...look } = tuning.frame;
  return {
    leftWord: 'SPACE',
    rightWord: 'SHARDS',
    screen: tuning.screen,
    ...look,
    rings: { ...look.rings, radii },
    riders,
    driftSpeed: rockDriftSpeed,
    lives: { makeIcon: () => ({ object: new Object3D(), dispose: () => undefined }), size: 0.5, spacing: 0.6, lean: 30, spinSpeed: { slowest: 0.03, fastest: 0.1 } },
  };
}

// These run without a browser. The settings are checked before any drawing
// surface is made, so a mistake stops with a clear message and takes no graphics memory.
describe('FrameArt settings', () => {
  it('refuses a rider on a ring that does not exist', () => {
    expect(() => new FrameArt(settings([rider(8)]))).toThrow(/ring 8/);
    expect(() => new FrameArt(settings([rider(-1)]))).toThrow(/ring -1/);
    expect(() => new FrameArt(settings([rider(1.5)]))).toThrow(/ring 1.5/);
  });

  it('refuses more rings than it can draw, or none', () => {
    expect(() => new FrameArt(settings([], [1, 2, 3, 4, 5, 6, 7, 8, 9]))).toThrow(/up to 8 rings/);
    expect(() => new FrameArt(settings([], []))).toThrow(/at least one ring/);
  });
});
