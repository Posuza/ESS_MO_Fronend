/** Keep MO loading feedback visible long enough to be readable. */
export const MIN_MO_LOADING_MS = 800;

export async function waitForMoLoading(startedAt: number): Promise<void> {
  const remaining = MIN_MO_LOADING_MS - (performance.now() - startedAt);
  if (remaining > 0) {
    await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
  }
}
