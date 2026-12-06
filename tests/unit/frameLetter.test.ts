import { describe, expect, it } from 'vitest';
import { easeOutBack, FrameLetter } from '../../src/shell/frame/letters/frameLetter';
import { tuning } from '../../src/tuning';

const motion = tuning.frame.letters;
const rest = { x: 2, y: 3 };
const step = 1 / 60;

function run(letter: FrameLetter, seconds: number): void {
  for (let t = 0; t < seconds - 1e-9; t += step) letter.update(step);
}

describe('easeOutBack', () => {
  it('starts at 0 and ends at 1', () => {
    expect(easeOutBack(0, 0.17)).toBeCloseTo(0, 10);
    expect(easeOutBack(1, 0.17)).toBeCloseTo(1, 10);
  });

  it('overshoots before settling when there is a bounce', () => {
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100, 0.17)));
    expect(peak).toBeGreaterThan(1.05);
    expect(peak).toBeLessThan(1.15);
  });

  it('never overshoots with no bounce', () => {
    for (let i = 0; i <= 100; i++) expect(easeOutBack(i / 100, 0)).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('FrameLetter', () => {
  it('rests in its place at normal size when nothing is happening', () => {
    const letter = new FrameLetter('S', rest, motion, 1);
    run(letter, 1);
    expect(letter.pose).toEqual({ x: 2, y: 3, tilt: 0, scale: 1 });
  });

  it('waits off screen, then flies in and lands exactly in its place', () => {
    const letter = new FrameLetter('S', rest, motion, 1);
    letter.flyIn({ x: -10, y: 3 }, 0.5);
    run(letter, 0.4);
    expect(letter.pose.x).toBe(-10);
    expect(letter.isFlying).toBe(true);
    run(letter, 0.1 + motion.flyInSeconds / 2);
    expect(letter.pose.x).toBeGreaterThan(-10);
    run(letter, motion.flyInSeconds);
    expect(letter.isFlying).toBe(false);
    expect(letter.pose.x).toBeCloseTo(2, 10);
  });

  it('shakes, then settles back exactly into place', () => {
    const letter = new FrameLetter('S', rest, motion, 1);
    letter.shake();
    letter.update(step);
    expect(letter.pose.x !== 2 || letter.pose.y !== 3 || letter.pose.tilt !== 0).toBe(true);
    run(letter, motion.shakeSeconds + 0.1);
    expect(letter.pose).toEqual({ x: 2, y: 3, tilt: 0, scale: 1 });
  });

  it('shakes the same way every time for the same seed', () => {
    const a = new FrameLetter('S', rest, motion, 7);
    const b = new FrameLetter('S', rest, motion, 7);
    a.shake();
    b.shake();
    for (let i = 0; i < 10; i++) {
      a.update(step);
      b.update(step);
      expect(a.pose).toEqual(b.pose);
    }
  });

  it('recedes to its smallest size halfway through, then comes back to full size', () => {
    const letter = new FrameLetter('S', rest, motion, 1);
    letter.recede(0);
    run(letter, motion.recedeSeconds / 2);
    expect(letter.pose.scale).toBeCloseTo(motion.recedeSmallest, 2);
    expect(letter.isReceding).toBe(true);
    run(letter, motion.recedeSeconds / 2 + 0.05);
    expect(letter.isReceding).toBe(false);
    expect(letter.pose.scale).toBe(1);
  });

  it('pulses gently within the tuned amount', () => {
    const letter = new FrameLetter('S', rest, motion, 1);
    letter.setPulsing(true);
    const sizes: number[] = [];
    for (let t = 0; t < motion.pulseSeconds; t += step) {
      letter.update(step);
      sizes.push(letter.pose.scale);
    }
    expect(Math.max(...sizes)).toBeCloseTo(1 + motion.pulseAmount, 2);
    expect(Math.min(...sizes)).toBeCloseTo(1 - motion.pulseAmount, 2);
  });

  /** The biggest change in size from one frame to the next. */
  function biggestStep(sizes: number[]): number {
    return Math.max(...sizes.slice(1).map((size, i) => Math.abs(size - (sizes[i] ?? size))));
  }
  // At 60 frames a second, a smooth pulse changes size by well under this much per frame.
  const smooth = (motion.pulseAmount * 2 * Math.PI) / (motion.pulseSeconds * 60) * 1.5;

  it("starts a lagging letter's pulse from normal size, with no jump", () => {
    const letter = new FrameLetter('S', rest, motion, 1, 5);
    letter.setPulsing(true);
    const sizes = [1];
    for (let t = 0; t < motion.pulseSeconds * 2; t += step) {
      letter.update(step);
      sizes.push(letter.pose.scale);
    }
    expect(biggestStep(sizes)).toBeLessThan(smooth);
    expect(Math.max(...sizes)).toBeGreaterThan(1 + motion.pulseAmount * 0.9);
  });

  it('eases back to normal size when the pulse stops, with no jump', () => {
    const letter = new FrameLetter('S', rest, motion, 1, 2);
    letter.setPulsing(true);
    run(letter, motion.pulseSeconds * 0.6);
    letter.setPulsing(false);
    const sizes = [letter.pose.scale];
    for (let t = 0; t < motion.pulseSeconds; t += step) {
      letter.update(step);
      sizes.push(letter.pose.scale);
    }
    expect(biggestStep(sizes)).toBeLessThan(smooth);
    expect(letter.pose.scale).toBe(1);
  });

  it('lags the letter before it in the pulse, so a wave runs down the word', () => {
    const first = new FrameLetter('S', rest, motion, 1, 0);
    const second = new FrameLetter('P', rest, motion, 2, 1);
    first.setPulsing(true);
    second.setPulsing(true);
    run(first, motion.pulseSeconds / 8);
    run(second, motion.pulseSeconds / 8);
    // Early in the pulse, the first letter has swelled further than the one behind it.
    expect(first.pose.scale).toBeGreaterThan(second.pose.scale);
  });
});
