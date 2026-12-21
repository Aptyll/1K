interface KeyboardLock {
  lock?(keys: readonly string[]): Promise<void>;
}

export const isFullScreen = (): boolean => document.fullscreenElement !== null;

/** Without the lock, a browser leaves full screen on Escape and never tells the game. */
export function setFullScreen(on: boolean): void {
  const keyboard = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
  const done = on
    ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => keyboard?.lock?.(['Escape']))
    : document.exitFullscreen();
  done.catch((error: unknown) => console.warn('Full screen is not available', error));
}
