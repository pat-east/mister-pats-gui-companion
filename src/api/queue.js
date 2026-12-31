// The service on the MiSTer has 5 workers for all its clients and can be slow, so requests wait here instead of piling up there.
export function createQueue(lanes) {
  let running = 0;
  const waiting = [];

  const pump = () => {
    while (running < lanes && waiting.length) {
      const { task, resolve, reject } = waiting.shift();
      running++;
      task().then(resolve, reject).finally(() => { running--; pump(); });
    }
  };

  return {
    // A background task starts only when nothing else is waiting.
    run(task, { droppable = false, background = false } = {}) {
      return new Promise((resolve, reject) => {
        const behind = background ? -1 : waiting.findIndex((entry) => entry.background);
        waiting.splice(behind < 0 ? waiting.length : behind, 0, { task, resolve, reject, droppable, background });
        pump();
      });
    },
    // Forgets what has not started yet and may be forgotten: the page that asked for it is gone.
    drop() {
      for (let i = waiting.length - 1; i >= 0; i--) {
        if (waiting[i].droppable) waiting.splice(i, 1)[0].reject(Object.assign(new Error('dropped'), { dropped: true }));
      }
    },
  };
}
