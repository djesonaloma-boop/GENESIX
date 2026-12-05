// Fonctions générales : thème, date, âge, images, erreurs
import { storage } from "../api/storage.js";

export function appliquerTheme() {
  const prefere = matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair";
  document.documentElement.dataset.theme = storage.lire("theme", prefere);
}

export function basculerTheme() {
  const suivant = document.documentElement.dataset.theme === "sombre" ? "clair" : "sombre";
  storage.ecrire("theme", suivant);
  document.documentElement.dataset.theme = suivant;
}

export function formaterDate(horodatage) {
  if (!horodatage?.toDate) return "";
  const d = horodatage.toDate();
  const aujourdhui = d.toDateString() === new Date().toDateString();
  return aujourdhui
    ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}

export function calculerAge(naissance, maintenant = new Date()) {
  const n = new Date(naissance);
  let age = maintenant.getFullYear() - n.getFullYear();
  const mois = maintenant.getMonth() - n.getMonth();
  if (mois < 0 || (mois === 0 && maintenant.getDate() < n.getDate())) age--;
  return age;
}

// Crée un élément sans innerHTML (protège contre l'injection de code)
export function creer(balise, classe = "", texte = "") {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  if (texte) el.textContent = texte;
  return el;
}

export function compresserImage(fichier, largeurMax = 900) {
  return new Promise((resoudre, rejeter) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, largeurMax / Math.max(img.width, img.height));
      const toile = document.createElement("canvas");
      toile.width = Math.round(img.width * ratio);
      toile.height = Math.round(img.height * ratio);
      toile.getContext("2d").drawImage(img, 0, 0, toile.width, toile.height);
      URL.revokeObjectURL(url);
      resoudre(toile.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rejeter(new Error("Image illisible.")); };
    img.src = url;
  });
}

const ERREURS = {
  "auth/email-already-in-use": "Cet e-mail a déjà un compte.",
  "auth/invalid-email": "Adresse e-mail invalide.",
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/weak-password": "Mot de passe trop faible (6 caractères minimum).",
  "auth/too-many-requests": "Trop d'essais. Réessaie plus tard.",
  "auth/network-request-failed": "Pas de connexion Internet.",
  "auth/operation-not-allowed": "Active la connexion E-mail/Mot de passe dans Firebase.",
  "permission-denied": "Accès refusé. Vérifie les règles Firestore."
};
export const messageErreur = (e) => ERREURS[e?.code] || e?.message || "Une erreur est survenue.";
