/* Télécommande TV NSD : pilote la Samsung UE49K5670 depuis l'iPhone, en Wi-Fi.
   Touches : canal "samsung.remote.control" de la TV (WebSocket, port 8001, sans autorisation sur ce modèle de 2016).
   Applis : lancées directement par l'API de la TV (POST /api/v2/applications/<id>), quel que soit l'écran affiché.
   État : lu toutes les 3 s sur la même API (qui autorise les pages web).
   Allumer : la TV éteinte n'écoute plus le réseau ; le relais du Mac (relais.mjs) envoie le signal de réveil. */
(function () {
  "use strict";
  // 19/12/2026 : TV passée du câble au wifi, nouvelle adresse (l'ancienne .195 enregistrée sur le téléphone est remplacée)
  var IP = localStorage.getItem("tv-ip");
  if (!IP || IP === "192.168.40.195") { IP = "192.168.40.134"; localStorage.setItem("tv-ip", IP); }
  var NOM = btoa("NSD Telecommande");
  // relais du Mac (réveil de la TV) : la page elle-même s'il la sert, sinon le Mac par son nom Bonjour
  var RELAIS = location.port === "8045" ? "" : (localStorage.getItem("relais") || "http://MacBook-Air.local:8045");
  var APPLIS = {
    "RN1MCdNq8t.Netflix": "Netflix", "evKhCgZelL.AmazonIgnitionLauncher2": "Prime Video", "9Ur5IzDKqV.TizenYouTube": "YouTube",
    "NSDecran01.EcranNSD": "le fond d'écran", "NSDaccue01.AccueilNSD": "l'accueil NSD"
  };
  var LOGOS = {
    netflix: '<svg viewBox="0 0 200 150"><rect width="200" height="150" fill="#000"/>' +
      '<path d="M74 22h22v106c-7-1-15-1-22 0z" fill="#B1060F"/><path d="M104 22h22v106c-7-1-15-1-22 0z" fill="#B1060F"/>' +
      '<path d="M74 22h22l30 104c-7-1-15-1-22 0z" fill="#E50914"/></svg>',
    prime: '<svg viewBox="0 0 200 150"><rect width="200" height="150" fill="#0F171E"/>' +
      '<text x="100" y="72" text-anchor="middle" fill="#fff" font-family="Bricolage, sans-serif" font-weight="800" font-size="50" letter-spacing="-1.5">prime</text>' +
      '<path d="M58 86c27 15 60 16 86 2" stroke="#00A8E1" stroke-width="7" fill="none" stroke-linecap="round"/>' +
      '<path d="M134 80l13 7-12 9" stroke="#00A8E1" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<text x="100" y="126" text-anchor="middle" fill="#fff" font-family="Bricolage, sans-serif" font-weight="700" font-size="30" letter-spacing="1">video</text></svg>',
    youtube: '<svg viewBox="0 0 200 150"><rect width="200" height="150" fill="#fff"/>' +
      '<rect x="40" y="33" width="120" height="84" rx="24" fill="#FF0000"/><path d="M88 55v40l35-20z" fill="#fff"/></svg>'
  };
  var $ = function (s) { return document.querySelector(s); };
  var allumee = null, ws = null, enAttente = [];

  // ------------------------------------------------ message bref
  var minuterie;
  function dire(t) { var m = $("#message"); m.textContent = t; m.style.display = "block";
    clearTimeout(minuterie); minuterie = setTimeout(function () { m.style.display = "none"; }, 2600); }

  // ------------------------------------------------ touches (WebSocket gardé ouvert)
  function connecter() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    try { ws = new WebSocket("ws://" + IP + ":8001/api/v2/channels/samsung.remote.control?name=" + NOM); }
    catch (e) { ws = null; return; }
    ws.onopen = function () { while (enAttente.length) envoyer(enAttente.shift()); };
    ws.onclose = function () { ws = null; };
    ws.onerror = function () { try { ws.close(); } catch (e) {} ws = null; };
  }
  function envoyer(cle) {
    ws.send(JSON.stringify({ method: "ms.remote.control",
      params: { Cmd: "Click", DataOfCmd: cle, Option: "false", TypeOfRemote: "SendRemoteKey" } }));
  }
  function touche(cle) {
    if (allumee === false && cle !== "KEY_POWER") { dire("La TV est éteinte"); return; }
    if (ws && ws.readyState === 1) envoyer(cle);
    else { enAttente = [cle]; connecter(); }
  }

  // ------------------------------------------------ lancer une appli
  function lancer(id) {
    if (allumee === false) { dire("La TV est éteinte"); return; }
    fetch("http://" + IP + ":8001/api/v2/applications/" + id, { method: "POST" })
      .then(function () { dire("J'ouvre " + APPLIS[id]); setTimeout(etat, 3500); })
      .catch(function () { dire("La TV ne répond pas"); });
  }

  // ------------------------------------------------ HDMI : la touche HDMI réseau est ignorée par cette TV ;
  // on ouvre l'accueil NSD, qui affiche l'entrée quand il reçoit la touche 1 ou 2
  function hdmi(n) {
    if (allumee === false) { dire("La TV est éteinte"); return; }
    dire("J'ouvre HDMI " + n);
    fetch("http://" + IP + ":8001/api/v2/applications/NSDaccue01.AccueilNSD", { method: "POST" })
      .then(function () { setTimeout(function () { touche("KEY_" + n); setTimeout(etat, 1500); }, 3500); })
      .catch(function () { dire("La TV ne répond pas"); });
  }

  // ------------------------------------------------ allumer / éteindre
  function power() {
    if (allumee) { touche("KEY_POWER"); dire("J'éteins la TV"); allumee = false; afficher(null); return; }
    dire("Réveil de la TV…");
    delai(fetch(RELAIS + "/allumer", { method: "POST" }), 6000).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) dire("Réveil impossible : " + (j.erreur || "relais"));
      var n = 0, t = setInterval(function () { n++; etat(); if (allumee || n > 10) clearInterval(t); }, 2000);
    }).catch(function () { dire("Pour allumer, le Mac doit être allumé"); });
  }

  // ------------------------------------------------ état de la TV
  function delai(p, ms) { return Promise.race([p, new Promise(function (_, n) { setTimeout(function () { n(new Error("délai")); }, ms); })]); }
  var occupe = false;
  function etat() {                         // une requête à la fois : la TV répond 500 si on l'interroge en rafale
    if (occupe) return; occupe = true;
    var ids = Object.keys(APPLIS);
    function suivant(i) {
      if (i >= ids.length) return Promise.resolve(null);
      return delai(fetch("http://" + IP + ":8001/api/v2/applications/" + ids[i]), 2500)
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (j) { return j.visible ? ids[i] : suivant(i + 1); });
    }
    delai(fetch("http://" + IP + ":8001/api/v2/"), 2500).then(function () {
      allumee = true; connecter(); return suivant(0).catch(function () { return null; });
    }).then(function (id) { afficher(id); }, function () { allumee = false; afficher(null); })
      .then(function () { occupe = false; }, function () { occupe = false; });
  }
  function afficher(id) {
    var e = $("#etat"), p = $("#power");
    e.className = allumee ? "allumee" : allumee === false ? "eteinte" : "";
    document.body.classList.toggle("hors-ligne", allumee === false);
    p.classList.toggle("eteinte", allumee === false);
    e.querySelector("span").textContent = allumee === false ? "TV éteinte ou hors du Wi-Fi"
      : id ? "À l'écran : " + APPLIS[id] : "TV allumée";
    var ps = document.querySelectorAll(".pastille[data-app]");
    for (var i = 0; i < ps.length; i++) ps[i].classList.toggle("active", ps[i].getAttribute("data-app") === id);
  }

  // ------------------------------------------------ boutons : appui visible, répétition en maintenant
  function brancher(b) {
    var cle = b.getAttribute("data-cle"), app = b.getAttribute("data-app"), rep = b.hasAttribute("data-repete"), t1, t2;
    function action() {
      if (cle === "KEY_HDMI1" || cle === "KEY_HDMI2") hdmi(cle.slice(-1));
      else if (cle) touche(cle); else if (app) lancer(app); else if (b.id === "power") power();
    }
    function fin() { b.classList.remove("appuye"); clearTimeout(t1); clearInterval(t2); }
    b.addEventListener("touchstart", function (e) {
      e.preventDefault(); b.classList.add("appuye"); action();
      if (rep) t1 = setTimeout(function () { t2 = setInterval(action, 140); }, 420);
    }, { passive: false });
    b.addEventListener("touchend", fin); b.addEventListener("touchcancel", fin);
    b.addEventListener("mousedown", function () { b.classList.add("appuye"); action(); });   // essais sur ordinateur
    b.addEventListener("mouseup", fin); b.addEventListener("mouseleave", fin);
  }
  var appl = document.querySelectorAll(".appli");
  for (var i = 0; i < appl.length; i++) appl[i].innerHTML = LOGOS[appl[i].getAttribute("data-logo")];
  var boutons = document.querySelectorAll("button[data-cle], button[data-app], #power");
  for (i = 0; i < boutons.length; i++) brancher(boutons[i]);
  $("#reglages").addEventListener("click", function () {
    var v = prompt("Adresse IP de la TV (Réglages TV > Général > Réseau > État du réseau)", IP);
    if (v) { IP = v.trim(); localStorage.setItem("tv-ip", IP); ws = null; etat(); }
  });

  // ------------------------------------------------ peinture en haut (même moteur que la TV)
  var canvas = $("#peinture"), PW = 900, PH = 280;
  var moteur = NSDPeinture.creer({ canvas: canvas, W: PW, H: PH, nappe: 70, houle: 0.9, longueur: [150, 250], largeur: 0.5,
                                    gouttes: false, graine: 33, trait: 6, ombre: [6, 7], filet: 5, reflet: 5 });
  var THEME = { fond: "#FFF4E4", encre: "#151515", ombre: "#151515",
                couleurs: ["#CDB8FF", "#FFC531", "#FF4F1F", "#FF7EB9", "#9EE6C8", "#FFB18A", "#CDB8FF"] };
  var echelle = 1;
  function taille() {
    var r = window.devicePixelRatio || 1, w = Math.min(window.innerWidth, 480);
    echelle = w / PW * r;
    canvas.width = Math.round(PW * echelle); canvas.height = Math.round(PH * echelle);
    canvas.style.width = w + "px"; canvas.style.height = (PH * w / PW) + "px";
  }
  window.addEventListener("resize", taille); taille();
  var debut = null;
  function boucle(ms) { if (debut === null) debut = ms; moteur.peindre((ms - debut) / 1000, 0, THEME, echelle); requestAnimationFrame(boucle); }
  requestAnimationFrame(boucle);

  etat(); setInterval(etat, 3000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) etat(); });
})();
