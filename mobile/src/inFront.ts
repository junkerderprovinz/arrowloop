type Off = () => void;

/** Where the app stands: in front of the person, or away. */
export interface Front {
  active: () => boolean;
  watch: (changed: (active: boolean) => void) => Off;
}

export type Stream<E> = (onEvent: (event: E) => void, onOpen: () => void) => Off;

/**
 * Runs `stream` only while the app is in front. With the screen off Android
 * draws no frames, and every render a run's events cause queues animation work
 * that the first frame back has to replay at once, which ran the heap out and
 * froze the app (#345). Opening again calls `onOpen`, so screens read what
 * went by meanwhile.
 */
export function whileInFront<E>(stream: Stream<E>, front: Front): Stream<E> {
  return (onEvent, onOpen) => {
    let stop: Off | null = null;
    const move = (active: boolean) => {
      if (active && !stop) {
        stop = stream(onEvent, onOpen);
      } else if (!active && stop) {
        stop();
        stop = null;
      }
    };
    move(front.active());
    const unwatch = front.watch(move);
    return () => {
      unwatch();
      stop?.();
      stop = null;
    };
  };
}
