/** Ports reject with user-safe messages; surface them rather than throwing. */
export async function attempt(run: () => Promise<void>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'something went wrong.';
  }
}
