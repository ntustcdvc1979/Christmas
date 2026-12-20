// Firebase 初始化。這組設定是公開的識別資訊，存取權限由 firestore.rules 控管。
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, signInAnonymously,
  GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import * as fs from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const config = {
  apiKey: 'AIzaSyC1kqzh_aGF-UqvDaAIhSRNmJ2q6VJttt8',
  authDomain: 'cdvc-christmas-2026.firebaseapp.com',
  projectId: 'cdvc-christmas-2026',
  appId: '1:991346390257:web:ffd6f0da4300020af7e550',
  messagingSenderId: '991346390257',
};

// 本機開發時網址加上 ?emu=1 會改連模擬器，不會動到正式資料。
export const emulated = location.hostname === 'localhost'
  && new URLSearchParams(location.search).has('emu');

// 主持人頁使用獨立的 app 名稱，登入狀態才不會和同一個瀏覽器的投影幕、使用者頁互相蓋掉。
export function connect(name = '[DEFAULT]') {
  const app = initializeApp(config, name);
  const auth = getAuth(app);
  const db = fs.getFirestore(app);
  if (emulated) {
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    fs.connectFirestoreEmulator(db, 'localhost', 8080);
  }
  return { auth, db };
}

export async function guest() {
  const c = connect();
  await c.auth.authStateReady();
  if (!c.auth.currentUser) await signInAnonymously(c.auth);
  return { ...c, uid: c.auth.currentUser.uid };
}

export const paths = {
  gifts: (db) => fs.collection(db, 'gifts'),
  wishes: (db) => fs.collection(db, 'wishes'),
  reveals: (db) => fs.collection(db, 'reveals'),
  state: (db) => fs.doc(db, 'event/state'),
  screen: (db) => fs.doc(db, 'event/screen'),
  draw: (db) => fs.doc(db, 'private/draw'),
  hosts: (db) => fs.doc(db, 'config/hosts'),
};

export const revealId = (i) => String(i).padStart(3, '0');

export {
  fs, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut,
};
