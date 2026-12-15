export function retry(attempt) {
  try { return attempt(); }
  catch (error) {
    // Only retry a process that failed to start because of a transient system error.
    if (!["EAGAIN", "EBUSY", "ETXTBSY"].includes(error.code)) throw error;
    console.warn("Retrying once after",error.code);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    return attempt();
  }
}
