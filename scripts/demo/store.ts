/**
 * Where the demo keeps the Career Record: this device's storage if the browser allows it,
 * otherwise the viewer's Claude account (signed-in viewers only), otherwise nowhere (memory).
 */
import { parseCareer, type Career } from '../../src/game/career';

const KEY = 'jobber-demo-career-v1';
export type StoreKind = 'device' | 'account' | 'none';

type DocRef = { get(): Promise<{ exists: boolean; data(): unknown; metadata?: { fromCache?: boolean } }>; set(v: unknown): Promise<void> };

const ls: Storage | null = (() => {
  try {
    localStorage.setItem('__jobber', '1');
    localStorage.removeItem('__jobber');
    return localStorage;
  } catch {
    return null;
  }
})();

let career: Career = parseCareer(null);
let kind: StoreKind = ls ? 'device' : 'none';
let cloud: DocRef | null = null;
let writing = false;
let again = false;

if (ls) {
  try {
    career = parseCareer(JSON.parse(ls.getItem(KEY) || 'null'));
  } catch {
    /* unreadable: start a fresh career */
  }
}

async function flush() {
  if (!cloud) return;
  if (writing) {
    again = true;
    return;
  }
  writing = true;
  try {
    await cloud.set(JSON.parse(JSON.stringify(career)));
  } catch {
    /* keep playing; the next save retries */
  }
  writing = false;
  if (again) {
    again = false;
    void flush();
  }
}

export const store = {
  get: () => career,
  kind: () => kind,
  save() {
    if (ls) {
      try {
        ls.setItem(KEY, JSON.stringify(career));
      } catch {
        /* storage full or blocked */
      }
    }
    void flush();
  },
  reset() {
    career = parseCareer(null);
    store.save();
  },
  /** Only used when this browser has no device storage for the page. */
  async connect(onLoad: () => void) {
    if (ls) return;
    const claude = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude;
    if (!claude?.use) return;
    const timeout = new Promise<[null, null]>((r) => setTimeout(() => r([null, null]), 10_000));
    const [db, user] = (await Promise.race([Promise.all([claude.use('db'), claude.use('user')]), timeout])) as [
      { collection(path: string): { doc(id: string): DocRef } } | null,
      { id(): Promise<string> } | null,
    ];
    if (!db || !user) return;
    try {
      const ref = db.collection('data/users/' + (await user.id())).doc('career');
      const snap = await ref.get();
      const remote = snap.exists ? parseCareer(snap.data()) : null;
      if (remote && remote.shows >= career.shows) career = remote;
      cloud = ref;
      kind = 'account';
      // Write only real play from this visit, never starter data.
      if (career.shows > (remote?.shows ?? 0) && !(snap.metadata?.fromCache && !snap.exists)) void flush();
      onLoad();
    } catch {
      /* stay in memory */
    }
  },
};
