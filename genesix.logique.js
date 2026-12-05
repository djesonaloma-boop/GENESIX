// Logique globale : authentification, navigation et affichage des pages
import * as hub from "../api/hub.js";
import { storage } from "../api/storage.js";
import { CONFIG } from "../backend/config.js";
import {
  appliquerTheme, basculerTheme, formaterDate, calculerAge,
  creer, compresserImage, messageErreur
} from "../lib/genesix-general.js";

const $ = (s) => document.querySelector(s);
const page = document.body.dataset.page;
const aller = (url) => location.replace(url);
const PUBLIQUES = ["accueil", "login", "register"];

appliquerTheme();
$("#theme")?.addEventListener("click", basculerTheme);

function info(texte, estErreur = true) {
  const zone = $("#info");
  zone.textContent = texte;
  zone.className = estErreur ? "info erreur" : "info";
}
const signaler = (e) => { console.error(e); info(messageErreur(e)); };

// Exécute une action de formulaire en bloquant le double envoi
function surEnvoi(formulaire, action) {
  formulaire.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const bouton = formulaire.querySelector("[type=submit]");
    bouton.disabled = true;
    info("");
    try { await action(); } catch (e) { signaler(e); }
    bouton.disabled = false;
  });
}

const pages = {
  accueil() {},

  login() {
    surEnvoi($("#form"), async () => {
      await hub.connecter($("#email").value, $("#motdepasse").value);
      aller("discussions.html");
    });
    $("#oubli").addEventListener("click", async () => {
      const email = $("#email").value.trim();
      if (!email) return info("Écris d'abord ton e-mail.");
      try {
        await hub.reinitialiser(email);
        info("Si ce compte existe, un e-mail de réinitialisation a été envoyé.", false);
      } catch (e) { signaler(e); }
    });
  },

  register() {
    surEnvoi($("#form"), async () => {
      const nom = $("#nom").value.trim();
      const naissance = $("#naissance").value;
      if (nom.length < 2) throw new Error("Le nom est trop court.");
      if (calculerAge(naissance) < CONFIG.ageMinimum)
        throw new Error(`Il faut avoir au moins ${CONFIG.ageMinimum} ans.`);
      await hub.inscrire({ nom, naissance, email: $("#email").value, motDePasse: $("#motdepasse").value });
      aller("discussions.html");
    });
  },

  discussions(moi) {
    $("#sortir").addEventListener("click", async () => { await hub.deconnecter(); aller("login.html"); });
    surEnvoi($("#form"), async () => {
      const id = await hub.ouvrirDiscussion($("#email").value);
      location.href = `conversation.html?id=${encodeURIComponent(id)}`;
    });
    hub.ecouterDiscussions((liste) => {
      const zone = $("#liste");
      zone.replaceChildren();
      if (!liste.length) zone.append(creer("p", "vide", "Aucune discussion. Ajoute un contact avec son e-mail."));
      for (const d of liste) {
        const autre = d.membres.find((u) => u !== moi.uid);
        const nom = d.noms?.[autre] || "Contact";
        const lien = creer("a", "ligne");
        lien.href = `conversation.html?id=${encodeURIComponent(d.id)}`;
        const centre = creer("span", "centre");
        centre.append(creer("strong", "", nom), creer("span", "apercu", d.dernier || "Nouvelle discussion"));
        lien.append(creer("span", "avatar", nom[0].toUpperCase()), centre, creer("time", "", formaterDate(d.majLe)));
        zone.append(lien);
      }
    }, signaler);
  },

  async conversation(moi) {
    const id = new URLSearchParams(location.search).get("id");
    if (!id || !id.split("_").includes(moi.uid)) return aller("discussions.html");
    const d = await hub.lireDiscussion(id);
    if (!d) return aller("discussions.html");
    $("#titre").textContent = d.noms?.[d.membres.find((u) => u !== moi.uid)] || "Contact";

    const champ = $("#texte");
    const brouillon = `brouillon:${moi.uid}:${id}`;
    champ.value = storage.lire(brouillon, "");
    champ.addEventListener("input", () => storage.ecrire(brouillon, champ.value));

    hub.ecouterMessages(id, (messages) => {
      const zone = $("#messages");
      zone.replaceChildren();
      for (const m of messages) {
        const bulle = creer("div", m.de === moi.uid ? "bulle moi" : "bulle");
        bulle.append(creer("span", "", m.texte), creer("time", "", formaterDate(m.creeLe)));
        zone.append(bulle);
      }
      zone.scrollTop = zone.scrollHeight;
    }, signaler);

    $("#form").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const texte = champ.value.trim();
      if (!texte) return;
      champ.value = "";
      storage.supprimer(brouillon);
      info("");
      // Pas d'await : le message s'affiche tout de suite, même avec un réseau lent
      hub.envoyerMessage(id, texte).catch((e) => {
        champ.value = texte;
        storage.ecrire(brouillon, texte);
        signaler(e);
      });
    });
  },

  story(moi) {
    let contacts = null;
    const bouton = $("#form [type=submit]");
    bouton.disabled = true;
    hub.ecouterDiscussions((liste) => {
      contacts = liste.map((d) => d.membres.find((u) => u !== moi.uid));
      bouton.disabled = false;
    }, signaler);

    surEnvoi($("#form"), async () => {
      const texte = $("#texte").value.trim();
      const fichier = $("#image").files[0];
      if (!texte && !fichier) throw new Error("Ajoute un texte ou une photo.");
      const image = fichier ? await compresserImage(fichier) : "";
      if (image.length > CONFIG.tailleMaxImage) throw new Error("Photo trop lourde, choisis-en une autre.");
      await hub.publierStory({ texte, image }, contacts);
      $("#form").reset();
      info("Story publiée pour 24 h.", false);
    });

    hub.ecouterStories((stories) => {
      const zone = $("#liste");
      zone.replaceChildren();
      if (!stories.length) zone.append(creer("p", "vide", "Aucune story pour le moment."));
      for (const s of stories) {
        const carte = creer("article", "story");
        carte.append(creer("strong", "", s.uid === moi.uid ? "Ma story" : s.nom), creer("time", "", formaterDate(s.creeLe)));
        if (s.image?.startsWith("data:image/")) {
          const img = creer("img");
          img.src = s.image;
          img.alt = `Story de ${s.nom}`;
          carte.append(img);
        }
        if (s.texte) carte.append(creer("p", "", s.texte));
        if (s.uid === moi.uid) {
          const suppr = creer("button", "discret", "Supprimer");
          suppr.addEventListener("click", () => hub.supprimerStory(s.id).catch(signaler));
          carte.append(suppr);
        }
        zone.append(carte);
      }
    }, signaler);
  }
};

// Garde d'accès : on ne réagit qu'au premier état connu
let demarre = false;
hub.surUtilisateur(async (user) => {
  if (demarre) {
    if (!user && !PUBLIQUES.includes(page)) aller("login.html");
    return;
  }
  demarre = true;
  const publique = PUBLIQUES.includes(page);
  if (user && publique) return aller("discussions.html");
  if (!user && !publique) return aller("login.html");
  try {
    if (user) hub.publierAnnuaire(user).catch(console.error);
    await pages[page]?.(user);
  } catch (e) { signaler(e); }
});
