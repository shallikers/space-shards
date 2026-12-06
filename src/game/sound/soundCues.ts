import type { RockSize } from '../play/rock';
import type { GameSounds } from './shardsSounds';

/** Something that can be listened to, such as a Signal. */
interface Listenable<T = void> {
  connect(listener: (payload: T) => void): () => void;
}

/** The round's events that make a sound. The round supplies them; see Round. */
export interface SoundEvents {
  readonly shipFired: Listenable;
  readonly rockHit: Listenable<{ readonly rock: { readonly size: RockSize }; readonly broken: boolean }>;
  readonly shipDestroyed: Listenable<unknown>;
  readonly saucerDestroyed: Listenable<unknown>;
  readonly rocksBumped: Listenable<{ readonly a: { readonly size: RockSize }; readonly b: { readonly size: RockSize }; readonly strength: number }>;
}

/**
 * Connect the round's events to the sounds they make: a shot when the ship
 * fires, a rumble for its size when a rock is hit, an explosion when the ship
 * is lost, a knock when rocks bump, a bang when a saucer is shot down. The saucer's
 * beeps follow its morse, so the game scene plays those. Kept apart from drawing so the pairing can be tested on its own.
 * Returns a function that disconnects them all.
 */
export function cueSounds(events: SoundEvents, sounds: GameSounds): () => void {
  const disconnect = [
    events.shipFired.connect(() => sounds.shot()),
    // A rumble, deeper for a bigger rock, and louder if the hit breaks it.
    events.rockHit.connect((hit) => sounds.rockHit(hit.rock.size, hit.broken)),
    events.shipDestroyed.connect(() => sounds.shipExploded()),
    events.saucerDestroyed.connect(() => sounds.saucerExploded()),
    // Two rocks bumping knock as the bigger of the two: the lower size number.
    events.rocksBumped.connect(({ a, b, strength }) => sounds.rockBump(Math.min(a.size, b.size) as RockSize, strength)),
  ];
  return () => disconnect.forEach((off) => off());
}
