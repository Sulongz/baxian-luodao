// 双份容错本地存档：主档损坏或隐私模式下自动回退备份档，不丢失孩子进度。
import { serialize, deserialize, SAVE_KEY, LEGACY_SAVE_KEY } from "./logic.js";
export const BACKUP_KEY = SAVE_KEY + "-backup";

// 访问 localStorage 本身也可能抛出 SecurityError。
export function createStorage(getStorage = () => window.localStorage) {
  function get(key) {
    try { return getStorage().getItem(key); } catch { return null; }
  }
  function set(key, text) {
    try {
      const storage = getStorage();
      storage.setItem(key, text);
      return storage.getItem(key) === text;
    } catch { return false; }
  }
  function remove(key) {
    try { getStorage().removeItem(key); return true; } catch { return false; }
  }
  function read() {
    let damaged = false;
    const keys = [SAVE_KEY, BACKUP_KEY, LEGACY_SAVE_KEY].filter(Boolean);
    for (const key of keys) {
      const text = get(key);
      if (!text) continue;
      const state = deserialize(text);
      if (state) return { state, key, damaged };
      damaged = true;
    }
    return { state: null, key: null, damaged };
  }
  function write(state) {
    const text = serialize(state);
    if (!text || !deserialize(text)) return false;
    const previous = get(SAVE_KEY);
    // 主档损坏时，保留已经验证过的上一份副本。
    if (previous && previous !== text && deserialize(previous)) set(BACKUP_KEY, previous);
    return set(SAVE_KEY, text);
  }
  return { get, set, remove, read, write };
}
