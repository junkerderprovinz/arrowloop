type Off = () => void;

function afterTimeout(ms: number, run: () => void): Off {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}

/**
 * Writes a typed value once the typing settles, so a typed path is one write.
 * A screen that closes calls `flush`, since the person took the value as
 * given the moment it was on the screen.
 */
export function settler<V>(ms: number, write: (value: V) => void, after: (ms: number, run: () => void) => Off = afterTimeout) {
  let held: { value: V; cancel: Off } | null = null;

  const drop = () => {
    held?.cancel();
    held = null;
  };

  return {
    later(value: V) {
      drop();
      held = {
        value,
        cancel: after(ms, () => {
          held = null;
          write(value);
        }),
      };
    },
    now(value: V) {
      drop();
      write(value);
    },
    flush() {
      if (!held) return;
      const { value } = held;
      drop();
      write(value);
    },
    drop,
    waiting: () => held !== null,
  };
}
