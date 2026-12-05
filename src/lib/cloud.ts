// Аккаунт через Google (Firebase Auth) и хранение настроек и «Моих мест» в Firestore.
// SDK Firebase загружается с gstatic только тогда, когда человек входит (или уже входил),
// поэтому без аккаунта приложение не тратит трафик. Конфиг ниже не секретный: данные защищают правила Firestore.

export const firebaseConfig = {
  apiKey: 'AIzaSyB2AtOryIoJJ03N3B8HOCfPPl_N7uo4XJI',
  authDomain: 'kozimbol-b13a7.firebaseapp.com',
  projectId: 'kozimbol-b13a7',
  storageBucket: 'kozimbol-b13a7.firebasestorage.app',
  messagingSenderId: '96059823583',
  appId: '1:96059823583:web:45109e8b47143db18fa06a',
}
const VERSION = '13.2.0'
const BASE = `https://www.gstatic.com/firebasejs/${VERSION}`
const FLAG = 'kb-cloud'

export type CloudUser = { uid: string; name: string; email: string }
export type CloudData = { settings?: Record<string, unknown>; places?: unknown[]; updatedAt?: number }

/* eslint-disable @typescript-eslint/no-explicit-any */
type Sdk = { auth: any; db: any; A: any; F: any }
let sdk: Promise<Sdk> | null = null
const load = (url: string): Promise<any> => import(/* @vite-ignore */ url)

function getSdk(): Promise<Sdk> {
  sdk ??= (async () => {
    const [app, A, F] = await Promise.all([load(`${BASE}/firebase-app.js`), load(`${BASE}/firebase-auth.js`), load(`${BASE}/firebase-firestore.js`)])
    const fb = app.initializeApp(firebaseConfig)
    const auth = A.getAuth(fb)
    return { auth, db: F.getFirestore(fb), A, F }
  })().catch((e) => {
    sdk = null
    throw e
  })
  return sdk
}

const toUser = (u: any): CloudUser | null => (u ? { uid: u.uid, name: u.displayName ?? '', email: u.email ?? '' } : null)
const hadAccount = () => {
  try { return localStorage.getItem(FLAG) === '1' } catch { return false }
}
const setFlag = (on: boolean) => {
  try { on ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG) } catch { /* ignore */ }
}

/** Следит за входом. SDK грузится сразу, только если человек раньше уже входил. */
export function watchUser(cb: (u: CloudUser | null) => void): () => void {
  let stop = () => {}
  let cancelled = false
  if (hadAccount()) {
    void getSdk().then(({ auth, A }) => {
      if (!cancelled) stop = A.onAuthStateChanged(auth, (u: any) => cb(toUser(u)))
    }).catch(() => cb(null))
  }
  return () => { cancelled = true; stop() }
}

export async function signIn(): Promise<CloudUser> {
  const { auth, A } = await getSdk()
  const res = await A.signInWithPopup(auth, new A.GoogleAuthProvider())
  setFlag(true)
  return toUser(res.user)!
}

export async function signOutCloud() {
  setFlag(false)
  const { auth, A } = await getSdk()
  await A.signOut(auth)
}

export async function readCloud(uid: string): Promise<CloudData | null> {
  const { db, F } = await getSdk()
  const snap = await F.getDoc(F.doc(db, 'users', uid))
  return snap.exists() ? (snap.data() as CloudData) : null
}

export async function writeCloud(uid: string, data: CloudData) {
  const { db, F } = await getSdk()
  await F.setDoc(F.doc(db, 'users', uid), { ...data, updatedAt: Date.now() })
}

export async function deleteCloud(uid: string) {
  const { db, F } = await getSdk()
  await F.deleteDoc(F.doc(db, 'users', uid))
  await signOutCloud()
}
