// The stored session of the modeler (demo/src/session.js): every tab keeps its own files, and what a
// closed tab leaves behind is there on the next visit. The browser is simulated: one localStorage and
// one set of Web Locks for all tabs, one sessionStorage per tab, which a duplicated tab gets a copy of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../../demo/src/session.js';

const storage = (content = {}) => Object.assign(Object.create({
  getItem(key) { return Object.hasOwn(this, key) ? this[key] : null; },
  setItem(key, value) { this[key] = String(value); },
  removeItem(key) { delete this[key]; }
}), content);

function browser({ webLocks = true, localStorage = storage() } = {}) {
  const holders = new Map(); // name of the lock -> the page that holds it
  const waiting = [];

  function page(sessionStorage) {
    const window = { localStorage, sessionStorage, navigator: {} };
    if (webLocks) {
      window.navigator.locks = {
        query: async () => ({ held: [...holders.keys()].map((name) => ({ name })), pending: [] }),
        request: (name, { ifAvailable, signal }, callback) => new Promise((resolve, reject) => {
          const grant = () => { holders.set(name, window); resolve(callback({ name })); };
          if (!holders.has(name)) { grant(); return; }
          if (ifAvailable) { resolve(callback(null)); return; }
          const alive = setInterval(() => {}, 1000); // the timer of AbortSignal.timeout() does not keep Node running
          const request = { name, grant: () => { clearInterval(alive); grant(); } };
          waiting.push(request);
          signal.addEventListener('abort', () => {
            clearInterval(alive);
            waiting.splice(waiting.indexOf(request), 1);
            reject(signal.reason);
          });
        })
      };
    }
    const stored = [];
    const session = createSession(window, { patience: 50, onStored: (now) => stored.push(now) });
    const leave = () => {
      for (const [name, holder] of holders) if (holder === window) holders.delete(name);
      for (const request of waiting.filter(({ name }) => !holders.has(name))) request.grant();
    };
    return {
      open: async () => names(await session.open()),
      stored, // what the session said after each save(): true, or false when the files did not fit
      save: (...files) => session.save({ current: files[0], files: files.map((file) => ({ file, xml: `<${file}>`, dirty: true })), decisionFiles: [] }),
      close: leave,
      reload() { leave(); return page(sessionStorage); },
      duplicate: () => page(storage({ ...sessionStorage })),
      leave,
      next: () => page(sessionStorage)
    };
  }
  return { localStorage, tab: () => page(storage()), sessions: () => Object.values(localStorage).map((text) => names(JSON.parse(text)).join()).sort() };
}
const names = (saved) => (saved?.files ?? []).map(({ file }) => file);

// Tabs that were opened one after the other, each with a file of its own.
async function tabsWith(b, ...files) {
  const tabs = [];
  for (const file of files) {
    const tab = b.tab();
    await tab.open();
    tab.save(file);
    tabs.push(tab);
    await new Promise((resolve) => { setTimeout(resolve, 2); }); // the time of storing tells which one is the last
  }
  return tabs;
}

test('a reload gives a tab its own files, also when another tab stored its files later', async () => {
  const b = browser();
  const [one, two] = await tabsWith(b, 'one', 'two');
  assert.deepEqual(await one.reload().open(), ['one']);
  one.save('one');
  assert.deepEqual(await two.reload().open(), ['two']);
});

test('a reload waits for the lock of the page before it', async () => {
  const [one] = await tabsWith(browser(), 'one');
  const next = one.next();
  const opened = next.open();
  setTimeout(one.leave, 10);
  assert.deepEqual(await opened, ['one']);
  next.save('changed');
  assert.deepEqual(await next.reload().open(), ['changed']);
});

test('"Close all" forgets the session of this tab only', async () => {
  const b = browser();
  const [one, two] = await tabsWith(b, 'one', 'two');
  two.save();
  assert.deepEqual(b.sessions(), ['one']);
  assert.deepEqual(await two.reload().open(), [], 'and it does not get the files of another tab instead');
  assert.deepEqual(await one.reload().open(), ['one']);
});

test('a new tab restores the last work that no open tab holds', async () => {
  const b = browser();
  const [one, two, three] = await tabsWith(b, 'one', 'two', 'three');
  assert.deepEqual(await b.tab().open(), [], 'every session is open in a tab');
  for (const tab of [three, two, one]) tab.close();
  const next = b.tab();
  assert.deepEqual(await next.open(), ['three']);
  next.save('three', 'four');
  assert.deepEqual(b.sessions(), ['one', 'three,four', 'two'], 'it goes on with the session, there is no copy');
  assert.deepEqual(await b.tab().open(), ['two']);
});

test('a duplicated tab starts with a copy and leaves the original alone', async () => {
  const b = browser();
  const [original] = await tabsWith(b, 'one');
  const copy = original.duplicate();
  assert.deepEqual(await copy.open(), ['one']);
  assert.deepEqual(await copy.reload().open(), ['one'], 'also after a reload without a change');
  copy.save('changed in the copy');
  assert.deepEqual(await original.reload().open(), ['one']);
});

test('the session of earlier versions, one for all tabs, is taken over once', async () => {
  const b = browser({ localStorage: storage({ 'synthea-modeler-session-v1': JSON.stringify({ current: 'old', files: [{ file: 'old', xml: '<old>', dirty: true }], decisionFiles: [] }) }) });
  const [one, two] = [b.tab(), b.tab()];
  assert.deepEqual(await one.open(), ['old']);
  assert.deepEqual(await two.open(), []);
  assert.deepEqual(b.sessions(), ['old']);
  assert.deepEqual(await one.reload().open(), ['old']);
});

test('sessions do not pile up: beyond the last ten, those that no open tab holds are removed', async () => {
  const b = browser();
  const files = Array.from({ length: 14 }, (_, i) => `file-${i}`);
  const [oldest, ...others] = await tabsWith(b, ...files);
  for (const tab of others) tab.close();
  assert.deepEqual(await b.tab().open(), ['file-13']);
  assert.deepEqual(b.sessions(), ['file-0', ...files.slice(4)].sort());
  assert.deepEqual(await oldest.reload().open(), ['file-0']);
});

test('nothing is stored or removed before the session is open', async () => {
  const b = browser();
  const [one] = await tabsWith(b, 'one');
  const next = one.reload();
  next.save();
  assert.deepEqual(await next.open(), ['one']);
});

test('a full storage keeps what was stored before, a blocked one stores nothing; both without an error', async () => {
  const b = browser();
  const [one] = await tabsWith(b, 'one');
  const { setItem } = Object.getPrototypeOf(b.localStorage);
  Object.getPrototypeOf(b.localStorage).setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  one.save('too large');
  Object.getPrototypeOf(b.localStorage).setItem = setItem;
  assert.deepEqual(await one.reload().open(), ['one']);

  const blocked = createSession({ navigator: {}, get localStorage() { throw new DOMException('blocked', 'SecurityError'); } });
  assert.equal(await blocked.open(), null);
  blocked.save({ files: [{ file: 'a' }] });
});

// Room for as many sessions of one file as `sessions` says.
const small = (sessions) => {
  const content = storage();
  Object.defineProperty(content, 'setItem', { value(name, text) {
    const used = Object.keys(this).filter((other) => other !== name).reduce((sum, other) => sum + this[other].length, 0);
    if (used + text.length > sessions * 120) throw new DOMException('full', 'QuotaExceededError');
    this[name] = text;
  } });
  return content;
};
const settled = () => new Promise((resolve) => { setTimeout(resolve, 5); });

test('a storage full of what closed tabs left behind: the oldest give way to the files of the open tab', async () => {
  const b = browser({ localStorage: small(4) });
  const [open, two, three, four] = await tabsWith(b, 'one', 'two', 'three', 'four');
  for (const tab of [two, three, four]) tab.close();
  open.save('one', 'more');
  await settled();
  assert.deepEqual(b.sessions(), ['four', 'one,more', 'three']);
  assert.deepEqual(await open.reload().open(), ['one', 'more']);
});

test('sessions that open tabs hold do not give way, and nothing does if that would not be enough', async () => {
  const b = browser({ localStorage: small(3) });
  const [one, two, three] = await tabsWith(b, 'one', 'two', 'three');
  one.save('one', 'more');
  await settled();
  assert.deepEqual(b.sessions(), ['one', 'three', 'two'], 'every session is open in a tab');
  for (const tab of [two, three]) tab.close();
  one.save('one', ...Array.from({ length: 12 }, (_, i) => `more-${i}`));
  await settled();
  assert.deepEqual(b.sessions(), ['one', 'three', 'two'], 'too large for the whole storage');
  one.save('one', 'more');
  one.save('one');
  await settled();
  assert.deepEqual(b.sessions(), ['one', 'three', 'two'], 'what is stored last fits without it');
});

test('the session says when the files do not fit into the storage, and when they are stored again', async () => {
  const b = browser();
  const [one] = await tabsWith(b, 'one');
  const { setItem } = Object.getPrototypeOf(b.localStorage);
  Object.getPrototypeOf(b.localStorage).setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  one.save('too large');
  await settled();
  one.save('too large', 'and more');
  await settled();
  assert.deepEqual(one.stored, [true, false, false]);
  one.save(); // "Close all": nothing is left to store
  assert.deepEqual(one.stored, [true, false, false, true]);
  Object.getPrototypeOf(b.localStorage).setItem = setItem;

  const noLocks = browser({ webLocks: false, localStorage: small(0) }).tab();
  await noLocks.open();
  noLocks.save('one');
  await settled();
  assert.deepEqual(noLocks.stored, [false], 'without Web Locks no room can be made');
});

test('files that fit after the sessions of closed tabs gave way count as stored', async () => {
  const b = browser({ localStorage: small(4) });
  const [open, two, three, four] = await tabsWith(b, 'one', 'two', 'three', 'four');
  for (const tab of [two, three, four]) tab.close();
  open.save('one', 'more');
  await settled();
  assert.deepEqual(open.stored, [true, true]);
});

test('without Web Locks (a page that is not served securely) a reload and the next visit work', async () => {
  const b = browser({ webLocks: false });
  const [one] = await tabsWith(b, 'one');
  assert.deepEqual(await one.reload().open(), ['one']);
  assert.deepEqual(await b.tab().open(), ['one']);
});
