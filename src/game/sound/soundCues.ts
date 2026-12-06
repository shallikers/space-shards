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
}

/**
 * Connect the round's events to the sounds they make: a shot when the ship
 * fires, a rumble for its size when a rock is hit, an explosion when the ship
 * is lost. Kept apart from drawing so the pairing can be tested on its own.
 * Returns a function that disconnects them all.
 */
export function cueSounds(events: SoundEvents, sounds: GameSounds): () => void {
  const disconnect = [
    events.shipFired.connect(() => sounds.shot()),
    // A rumble, deeper for a bigger rock, and louder if the hit breaks it.
    events.rockHit.connect((hit) => sounds.rockHit(hit.rock.size, hit.broken)),
    events.shipDestroyed.connect(() => sounds.shipExploded()),
  ];
  return () => disconnect.forEach((off) => off());
}
