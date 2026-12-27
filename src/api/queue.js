// The service on the MiSTer takes 4 connections and can be slow, so requests wait here instead of piling up there.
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
    run(task, { droppable = false } = {}) {
      return new Promise((resolve, reject) => {
        waiting.push({ task, resolve, reject, droppable });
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
