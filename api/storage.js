// Sauvegarde locale (localStorage), protégée si le navigateur la bloque
const PREFIXE = "genesix:";

export const storage = {
  lire(cle, defaut = null) {
    try {
      const v = localStorage.getItem(PREFIXE + cle);
      return v === null ? defaut : JSON.parse(v);
    } catch { return defaut; }
  },
  ecrire(cle, valeur) {
    try { localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur)); } catch {}
  },
  supprimer(cle) {
    try { localStorage.removeItem(PREFIXE + cle); } catch {}
  }
};
