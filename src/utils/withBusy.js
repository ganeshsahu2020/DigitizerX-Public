// Use this any time you toggle a loader/spinner flag in state.
// Example: await withBusy(setLoading, async () => { ... });

export async function withBusy(setter, fn) {
  setter(true);
  try {
    return await fn();
  } finally {
    setter(false); // always clears, even on throw or abort
  }
}
