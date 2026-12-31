// The session of a tab: its open files, kept in this browser, so that a reload or the next visit gives
// them back. Best effort: the storage can be blocked, or too small, then the modeler works without it.
//
// Every tab has a session of its own, one entry of localStorage. The tab remembers the key of the entry
// in sessionStorage, and it holds a Web Lock of that name for as long as it is open, which tells the
// other tabs that the session is in use. The browser releases the lock with the tab. So
// - a reloaded tab finds its key and gets its lock back;
// - a new tab goes on with the session that was stored last among those no open tab holds;
// - a duplicated tab finds the key too (sessionStorage is copied with the tab), but not the lock: it
//   starts with a copy, under a key of its own.
const PREFIX = 'synthea-modeler-session-v2-';
const TAB_KEY = 'synthea-modeler-session';

// The one session all tabs shared before.
const SHARED_KEY = 'synthea-modeler-session-v1';

// More sessions than this are not kept, except for those of open tabs.
const MAX_SESSIONS = 10;

/**
 * @param {Window} window
 * @param {object} [options]
 * @param {number} [options.patience] how long (ms) a reloaded tab waits until the page before it is gone
 * @param {(stored: boolean) => void} [options.onStored] called after each save(): false when the files
 *   did not fit into the storage, also after making room, so a reload would not give them back
 */
export function createSession(window, { patience = 1000, onStored = () => {} } = {}) {
  let key = null; // nothing is stored before open() has found the session of this tab
  let unsaved = null; // what did not fit into the storage

  // Takes the lock for as long as this page lives. False: another tab holds it. Without Web Locks (a
  // page served over plain http from another computer) no tab knows of the others.
  const hold = (name, options) => new Promise((resolve) => {
    if (!window.navigator.locks) { resolve(true); return; }
    window.navigator.locks.request(name, options, (lock) => {
      resolve(!!lock);
      return lock && new Promise(() => {});
    }).catch(() => resolve(false));
  });
  const holdIfFree = (name) => hold(name, { ifAvailable: true });

  const read = (name) => {
    try { return JSON.parse(window.localStorage.getItem(name)); } catch { return null; }
  };

  // The keys of all stored sessions, the last stored one first.
  const stored = () => Object.keys(window.localStorage)
    .filter((name) => name.startsWith(PREFIX))
    .map((name) => ({ name, savedAt: read(name)?.savedAt ?? 0 }))
    .sort((a, b) => b.savedAt - a.savedAt)
    .map(({ name }) => name);

  // False: it does not fit into the storage.
  function write({ current, files, decisionFiles }) {
    try {
      if (files.length) window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), current, files, decisionFiles }));
      else window.localStorage.removeItem(key);
      return true;
    } catch { return false; }
  }

  // The storage is full: the sessions closed tabs left behind give way to the files of this tab, the
  // oldest first. If that is not enough, they stay, and so does what this tab stored before.
  async function makeRoom() {
    const { held } = await window.navigator.locks.query();
    if (!unsaved) return; // meanwhile something smaller was stored
    const removed = [];
    for (const name of stored().filter((name) => !held.some((lock) => lock.name === name)).reverse()) {
      removed.push([name, window.localStorage.getItem(name)]);
      window.localStorage.removeItem(name);
      if (write(unsaved)) { unsaved = null; return; }
    }
    for (const [name, text] of removed) window.localStorage.setItem(name, text);
  }

  /** Stores the open files of this tab, or forgets its session when there are none. */
  function save(session) {
    if (!key) return;
    unsaved = write(session) ? null : session;
    if (!unsaved) { onStored(true); return; }
    makeRoom().catch(() => { /* not stored */ }).then(() => onStored(!unsaved));
  }

  async function find() {
    const { localStorage, sessionStorage } = window;
    const own = sessionStorage.getItem(TAB_KEY);
    let name = null;
    let saved = null;
    if (own) {
      if (await hold(own, { signal: AbortSignal.timeout(patience) })) name = own;
      saved = read(own);
    } else if (localStorage.getItem(SHARED_KEY)) {
      saved = read(SHARED_KEY);
      localStorage.removeItem(SHARED_KEY);
    } else {
      for (const candidate of stored()) {
        if (!(await holdIfFree(candidate))) continue;
        name = candidate;
        saved = read(candidate);
        break;
      }
    }
    const isNew = !name;
    if (isNew) {
      name = `${PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
      await holdIfFree(name);
    }
    for (const old of stored().slice(MAX_SESSIONS)) {
      if (old !== name && await holdIfFree(old)) localStorage.removeItem(old);
    }
    sessionStorage.setItem(TAB_KEY, name);
    key = name;
    if (isNew && saved) save(saved);
    return saved;
  }

  return {
    /** Finds the session of this tab; resolves to what save() stored there, or to null. */
    open: () => find().catch(() => null),
    save
  };
}
