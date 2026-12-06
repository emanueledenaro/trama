import type { AppState } from "@shared/domain";
import type { TramaBridge } from "@shared/ipc";
import { GESTURE_EVENTS, GestureClock } from "@shared/personGesture";

/**
 * The bridge under Tauri (Rust migration, phase 0): the same `window.trama` the Electron preload exposes, over Tauri's
 * commands and events. Under Electron the preload already set `window.trama` and this does nothing.
 *
 * Open point for phase 4: the Electron preload keeps the gesture clock in an isolated world the page cannot reach
 * (issue #597). Here the clock lives in the page; the Tauri isolation pattern has to restore that guarantee before
 * the shell replaces Electron.
 */

interface TauriGlobals {
  core: { invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> };
  event: { listen<T>(event: string, handler: (event: { payload: T }) => void): Promise<() => void> };
}

/** Subscribes to a Tauri event and returns a synchronous unsubscribe, as the Electron bridge does. */
function subscribe<T>(tauri: TauriGlobals, event: string, listener: (payload: T) => void): () => void {
  let stop: (() => void) | null = null;
  let stopped = false;
  void tauri.event.listen<T>(event, ({ payload }) => listener(payload)).then((unlisten) => {
    if (stopped) unlisten();
    else stop = unlisten;
  });
  return () => {
    stopped = true;
    stop?.();
  };
}

/** Builds the bridge over the Tauri globals. Exported for the tests. */
export function tauriBridge(tauri: TauriGlobals, gestures: GestureClock, now: () => number): TramaBridge {
  return {
    invoke: (action, payload) =>
      tauri.core.invoke("trama_action", { action, payload: payload ?? null, meta: { gesture: gestures.covers(now()) } }),
    getState: () => tauri.core.invoke<AppState>("trama_state"),
    onState: (listener) => subscribe<AppState>(tauri, "trama:state", listener),
    onMenu: (listener) => subscribe<string>(tauri, "trama:menu", listener),
  };
}

/** Installs `window.trama` when the page runs inside Tauri and no preload set it. */
export function installTauriBridge(target: Window & { trama?: TramaBridge; __TAURI__?: TauriGlobals }): void {
  if (target.trama || !target.__TAURI__) return;
  const gestures = new GestureClock();
  for (const type of GESTURE_EVENTS) target.addEventListener(type, (event) => gestures.note(event, performance.now()), { capture: true });
  target.trama = tauriBridge(target.__TAURI__, gestures, () => performance.now());
}

installTauriBridge(window as Window & { trama?: TramaBridge; __TAURI__?: TauriGlobals });
