// Le cerveau central : toutes les opérations sur les données passent par ici
import * as fb from "../backend/firebase.js";
import { CONFIG } from "../backend/config.js";

const { auth, db } = fb;
const emailPropre = (e) => e.trim().toLowerCase();
const enListe = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
const temps = (t) => (t?.toMillis ? t.toMillis() : 0);

/* ---------- Comptes ---------- */
export const surUtilisateur = (callback) => fb.onAuthStateChanged(auth, callback);

export async function inscrire({ nom, email, motDePasse, naissance }) {
  const { user } = await fb.createUserWithEmailAndPassword(auth, emailPropre(email), motDePasse);
  await fb.updateProfile(user, { displayName: nom.trim() });
  await fb.setDoc(fb.doc(db, "users", user.uid), {
    nom: nom.trim(), naissance, creeLe: fb.serverTimestamp()
  });
  await publierAnnuaire(user, nom.trim());
}

// L'annuaire permet de trouver un contact par son e-mail exact (sans lister les membres)
export function publierAnnuaire(user = auth.currentUser, nom = user.displayName) {
  return fb.setDoc(fb.doc(db, "annuaire", emailPropre(user.email)), {
    uid: user.uid, nom: nom || user.email.split("@")[0]
  });
}

export const connecter = (email, motDePasse) =>
  fb.signInWithEmailAndPassword(auth, emailPropre(email), motDePasse);
export const reinitialiser = (email) => fb.sendPasswordResetEmail(auth, emailPropre(email));
export const deconnecter = () => fb.signOut(auth);

/* ---------- Discussions ---------- */
export async function ouvrirDiscussion(email) {
  const moi = auth.currentUser;
  const fiche = await fb.getDoc(fb.doc(db, "annuaire", emailPropre(email)));
  if (!fiche.exists()) throw new Error("Aucun compte GENESIX avec cet e-mail.");
  const autre = fiche.data();
  if (autre.uid === moi.uid) throw new Error("C'est ton propre e-mail.");

  const membres = [moi.uid, autre.uid].sort();
  const id = membres.join("_");
  const ref = fb.doc(db, "discussions", id);
  if (!(await fb.getDoc(ref)).exists()) {
    await fb.setDoc(ref, {
      membres,
      noms: { [moi.uid]: moi.displayName || "Moi", [autre.uid]: autre.nom },
      dernier: "",
      majLe: fb.serverTimestamp()
    });
  }
  return id;
}

export function ecouterDiscussions(callback, erreur) {
  const q = fb.query(fb.collection(db, "discussions"),
    fb.where("membres", "array-contains", auth.currentUser.uid));
  return fb.onSnapshot(q,
    (s) => callback(enListe(s).sort((a, b) => temps(b.majLe) - temps(a.majLe))), erreur);
}

export const lireDiscussion = async (id) =>
  (await fb.getDoc(fb.doc(db, "discussions", id))).data();

export function ecouterMessages(id, callback, erreur) {
  const q = fb.query(fb.collection(db, "discussions", id, "messages"),
    fb.orderBy("creeLe"), fb.limitToLast(100));
  return fb.onSnapshot(q, (s) => callback(enListe(s)), erreur);
}

export function envoyerMessage(id, texte) {
  const lot = fb.writeBatch(db);
  lot.set(fb.doc(fb.collection(db, "discussions", id, "messages")), {
    de: auth.currentUser.uid, texte, creeLe: fb.serverTimestamp()
  });
  lot.update(fb.doc(db, "discussions", id), {
    dernier: texte.slice(0, 80), majLe: fb.serverTimestamp()
  });
  return lot.commit();
}

/* ---------- Stories (visibles 24 h par tes contacts) ---------- */
export function publierStory({ texte, image }, contacts) {
  const moi = auth.currentUser;
  return fb.addDoc(fb.collection(db, "stories"), {
    uid: moi.uid,
    nom: moi.displayName || "Moi",
    texte,
    image,
    audience: [...new Set([moi.uid, ...contacts])].slice(0, 200),
    creeLe: fb.serverTimestamp()
  });
}

export function ecouterStories(callback, erreur) {
  const q = fb.query(fb.collection(db, "stories"),
    fb.where("audience", "array-contains", auth.currentUser.uid));
  return fb.onSnapshot(q, (s) => {
    const limite = Date.now() - CONFIG.dureeStoryMs;
    const toutes = enListe(s);
    // Nettoie mes propres stories expirées
    toutes.filter((x) => x.uid === auth.currentUser.uid && temps(x.creeLe) <= limite)
      .forEach((x) => supprimerStory(x.id).catch(() => {}));
    callback(toutes.filter((x) => temps(x.creeLe) > limite)
      .sort((a, b) => temps(b.creeLe) - temps(a.creeLe)));
  }, erreur);
}

export const supprimerStory = (id) => fb.deleteDoc(fb.doc(db, "stories", id));
