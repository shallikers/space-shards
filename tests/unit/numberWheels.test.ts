import { describe, expect, it } from 'vitest';
import { NumberWheels } from '../../src/shell/scores/numberWheels';

const motion = { maxSpeed: 12, ease: 6 };

/** Run the wheels, recording every position each wheel passes through. */
function roll(wheels: NumberWheels, seconds: number): number[][] {
  const seen: number[][] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    wheels.update(1 / 60);
    seen.push([...wheels.positions]);
  }
  return seen;
}

describe('NumberWheels', () => {
  it('rolls only the digits that change, up through the digits between', () => {
    const wheels = new NumberWheels(6, motion, 1300);
    wheels.rollTo(1500);
    const seen = roll(wheels, 2);
    // Only the hundreds wheel moves, and it passes 4 on the way from 3 to 5.
    for (const frame of seen) expect([frame[0], frame[1], frame[2], frame[4], frame[5]]).toEqual([0, 0, 1, 0, 0]);
    expect(seen.some((frame) => (frame[3] ?? 0) > 3.9 && (frame[3] ?? 0) < 4.1)).toBe(true);
    expect(wheels.positions).toEqual([0, 0, 1, 5, 0, 0]);
    expect(wheels.settled).toBe(true);
  });

  it('only ever rolls upwards, wrapping from 9 to 0', () => {
    const wheels = new NumberWheels(2, motion, 19);
    wheels.rollTo(21);
    const units = roll(wheels, 2).map((frame) => frame[1] ?? 0);
    // The units wheel goes 9, then over the top to 0, then up to 1.
    expect(units.some((position) => position < 0.5)).toBe(true);
    expect(wheels.positions).toEqual([2, 1]);
  });

  it('changes course to a new number that arrives mid-roll, still rolling upwards', () => {
    const wheels = new NumberWheels(4, motion, 1300);
    wheels.rollTo(1500);
    roll(wheels, 0.05);
    const midway = wheels.positions[1] ?? 0;
    expect(midway).toBeGreaterThan(3);
    expect(midway).toBeLessThan(5);
    wheels.rollTo(1700);
    const seen = roll(wheels, 2).map((frame) => frame[1] ?? 0);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual((seen[i - 1] ?? 0) - 1e-9);
    expect(wheels.positions).toEqual([1, 7, 0, 0]);
  });

  it('jumps straight to a number when asked, with no rolling', () => {
    const wheels = new NumberWheels(4, motion, 7000);
    wheels.setTo(0);
    expect(wheels.positions).toEqual([0, 0, 0, 0]);
    expect(wheels.settled).toBe(true);
  });
});
