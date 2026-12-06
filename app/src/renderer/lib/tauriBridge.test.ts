import { describe, expect, it, vi } from "vitest";
import { GestureClock } from "@shared/personGesture";

vi.stubGlobal("window", { addEventListener: () => undefined });
const { installTauriBridge, tauriBridge } = await import("./tauriBridge");

function fakeTauri() {
  const listeners = new Map<string, (event: { payload: unknown }) => void>();
  const unlisten = vi.fn();
  return {
    listeners,
    unlisten,
    core: { invoke: vi.fn(async () => "ok") },
    event: {
      listen: vi.fn(async (event: string, handler: (event: { payload: unknown }) => void) => {
        listeners.set(event, handler);
        return unlisten;
      }),
    },
  };
}

describe("tauriBridge", () => {
  it("sends an action with its payload and whether a gesture started it", async () => {
    const tauri = fakeTauri();
    const gestures = new GestureClock();
    gestures.note({ isTrusted: true, type: "click" }, 1_000);
    const bridge = tauriBridge(tauri as never, gestures, () => 2_000);
    await bridge.invoke("project:open", { path: "/tmp/p" });
    expect(tauri.core.invoke).toHaveBeenCalledWith("trama_action", { action: "project:open", payload: { path: "/tmp/p" }, meta: { gesture: true } });
  });

  it("marks an action without a recent gesture", async () => {
    const tauri = fakeTauri();
    const bridge = tauriBridge(tauri as never, new GestureClock(), () => 2_000);
    await bridge.invoke("project:openDemo", undefined);
    expect(tauri.core.invoke).toHaveBeenCalledWith("trama_action", { action: "project:openDemo", payload: null, meta: { gesture: false } });
  });

  it("reads the state and passes on state events until unsubscribed", async () => {
    const tauri = fakeTauri();
    const bridge = tauriBridge(tauri as never, new GestureClock(), () => 0);
    await bridge.getState();
    expect(tauri.core.invoke).toHaveBeenCalledWith("trama_state");
    const seen: unknown[] = [];
    const stop = bridge.onState((state) => seen.push(state));
    await Promise.resolve();
    tauri.listeners.get("trama:state")!({ payload: { language: "it" } });
    expect(seen).toEqual([{ language: "it" }]);
    stop();
    expect(tauri.unlisten).toHaveBeenCalled();
  });

  it("leaves an existing bridge alone", () => {
    const existing = { invoke: vi.fn() };
    const target = { trama: existing, __TAURI__: fakeTauri(), addEventListener: vi.fn() };
    installTauriBridge(target as never);
    expect(target.trama).toBe(existing);
    expect(target.addEventListener).not.toHaveBeenCalled();
  });
});
