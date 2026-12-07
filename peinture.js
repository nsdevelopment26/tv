/* Moteur de peinture NSD, partagé par l'Écran NSD et l'Accueil NSD (TV Samsung 2016, ES5 seulement).
   Une seule nappe de peinture qui coule depuis le haut, d'un seul tenant : un bord bas en vague continue sur toute
   la largeur, les couleurs côte à côte séparées par des filets d'encre ondulés, des coulures qui respirent, des
   gouttes (option), ombre dure, contour d'encre et reflets. Plus de colonnes posées les unes sur les autres
   (demande de Nelson du 07/12/2026). Chaque morceau est tracé à part : un seul tracé ferait des trous.
   Les applis lisent ce fichier par un lien (app/peinture.js, accueil/peinture.js) ; installer-tv.sh le recopie. */
var NSDPeinture = (function () {
  "use strict";

  function creer(o) {
    var W = o.W, H = o.H, ctx = o.canvas.getContext("2d");
    var graine = o.graine || 12;
    function hasard() { graine = (graine * 16807) % 2147483647; return (graine - 1) / 2147483646; }
    function entre(a, b) { return a + (b - a) * hasard(); }

    var n = 7, larg = W / n, T = 0;
    var TRAIT = o.trait || 6, OMBRE = o.ombre || [8, 9], FILET = o.filet || 5, HOULE = o.houle || 1;
    var bords = [], coulures = [], gouttes = [];

    // bords entre les couleurs : presque verticaux, ondulés, qui ondulent doucement dans le temps
    for (var i = 0; i <= n; i++) {
      var bout = i === 0 || i === n;
      bords.push({ x: i === 0 ? -50 : i === n ? W + 50 : larg * i, amp: bout ? 0 : entre(14, 26),
                   f: entre(0.012, 0.022), ph: entre(0, 6.28) });
    }
    // coulures : toujours à l'intérieur de leur couleur (assez loin des bords pour que la vague ne les coupe pas)
    function ajoute(b, x, w) {
      coulures.push({ bande: b, x: x, w: w, base: entre(o.longueur[0], o.longueur[1]), amp: entre(0.10, 0.20),
                      vit: entre(0.18, 0.42), phase: entre(0, 6.28), avant: 0 });
    }
    for (i = 0; i < n; i++) {
      var a = larg * i, b = a + larg, k = o.largeur || 1;
      if (hasard() < 0.4) {
        var w = entre(44, 66) * k, m = w + 32;
        ajoute(i, entre(a + m, b - m), w);
      } else {
        var w1 = entre(28, 40) * k, w2 = entre(28, 40) * k;
        ajoute(i, entre(a + w1 + 32, a + w1 + 50), w1);
        ajoute(i, entre(b - w2 - 50, b - w2 - 32), w2);
      }
    }

    function nappeY(x) {
      return o.nappe + HOULE * (15 * Math.sin(x * 0.0042 + T * 0.30) + 8 * Math.sin(x * 0.0105 - T * 0.22 + 1.7)
                                + 4 * Math.sin(x * 0.026 + T * 0.5 + 0.6));
    }
    function bordX(j, y) { var d = bords[j]; return d.x + d.amp * Math.sin(y * d.f + d.ph + T * 0.25); }
    function longueur(c) { return c.base * (1 + c.amp * Math.sin(T * c.vit + c.phase)); }

    // points d'un bord, du haut de l'écran jusqu'au bas de la nappe
    function descente(j) {
      var pts = [], y = -60, x;
      for (;;) {
        x = bordX(j, y);
        var yn = nappeY(x);
        if (y >= yn) { pts.push([x, yn]); return pts; }
        pts.push([x, y]); y += 18;
      }
    }

    // ------------------------------------------------ formes
    function nappe() {
      ctx.beginPath(); ctx.moveTo(-50, -60);
      for (var x = -50; x <= W + 50; x += 30) ctx.lineTo(x, nappeY(x));
      ctx.lineTo(W + 50, -60); ctx.closePath();
    }
    function bandeNappe(i) {               // la part de nappe d'une couleur, entre ses deux bords
      var g = descente(i), d = descente(i + 1), k;
      ctx.beginPath(); ctx.moveTo(g[0][0], g[0][1]);
      for (k = 1; k < g.length; k++) ctx.lineTo(g[k][0], g[k][1]);
      var xg = g[g.length - 1][0], xd = d[d.length - 1][0];
      for (var x = xg + 24; x < xd; x += 24) ctx.lineTo(x, nappeY(x));
      for (k = d.length - 1; k >= 0; k--) ctx.lineTo(d[k][0], d[k][1]);
      ctx.closePath();
    }
    function coulure(c, action) {
      var L = longueur(c), y0 = nappeY(c.x), g = c.x - c.w / 2, d = c.x + c.w / 2, r = c.w / 2;
      ctx.beginPath(); ctx.moveTo(g, y0 - 12); ctx.lineTo(d, y0 - 12); ctx.lineTo(d, L - r);
      ctx.arc(c.x, L - r, r, 0, Math.PI, false); ctx.closePath(); ctx[action]();
      var bu = c.w * 0.62, cy = L - 0.6 * bu;
      ctx.beginPath(); ctx.moveTo(c.x + bu, cy);
      if (ctx.ellipse) ctx.ellipse(c.x, cy, bu, bu * 0.9, 0, 0, Math.PI * 2); else ctx.arc(c.x, cy, bu, 0, Math.PI * 2);
      ctx[action]();
      conge(g, -c.w * 0.45, action); conge(d, c.w * 0.45, action);
    }
    function conge(x, f, action) {         // raccord arrondi entre la nappe et la coulure
      var xe = x + f, ye = nappeY(xe), yx = nappeY(x), s = f > 0 ? 3 : -3, k;
      ctx.beginPath(); ctx.moveTo(xe, ye);
      if (action === "fill") {
        for (k = 1; k <= 6; k++) { var xi = xe + (x - xe) * k / 6; ctx.lineTo(xi, nappeY(xi) - 6); }
        ctx.lineTo(x - s, yx - 6); ctx.lineTo(x - s, yx + Math.abs(f)); ctx.lineTo(x, yx + Math.abs(f));
        ctx.quadraticCurveTo(x, ye, xe, ye); ctx.closePath(); ctx.fill();
      } else { ctx.moveTo(x, yx + Math.abs(f)); ctx.quadraticCurveTo(x, ye, xe, ye); ctx.stroke(); }
    }
    function goutte(g) {
      ctx.beginPath(); ctx.moveTo(g.x + g.r, g.y);
      if (ctx.ellipse) ctx.ellipse(g.x, g.y, g.r, g.r * 1.12, 0, 0, Math.PI * 2); else ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
    }

    // ------------------------------------------------ une image
    function peindre(t, dt, th, echelle) {
      T = t;
      var i, k, c;
      ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
      ctx.fillStyle = th.fond; ctx.fillRect(0, 0, W, H);
      ctx.lineJoin = "round"; ctx.lineCap = "round";

      if (o.gouttes) {                       // une goutte se détache quand la coulure commence à remonter
        for (i = 0; i < coulures.length; i++) {
          c = coulures[i]; var v = Math.cos(t * c.vit + c.phase);
          if (c.avant > 0 && v <= 0 && hasard() < 0.75)
            gouttes.push({ x: c.x, y: longueur(c) + 4, r: c.w * entre(0.24, 0.32), vy: 30, bande: c.bande });
          c.avant = v;
        }
        for (k = gouttes.length - 1; k >= 0; k--) {
          var g = gouttes[k]; g.vy += 900 * dt; g.y += g.vy * dt;
          if (g.y - g.r > H + 40) gouttes.splice(k, 1);
        }
      }

      // 1. ombre dure, 2. contour d'encre (la même silhouette, épaissie)
      var passes = [[th.ombre, OMBRE[0], OMBRE[1]], [th.encre, 0, 0]];
      for (var p = 0; p < 2; p++) {
        ctx.save(); ctx.translate(passes[p][1], passes[p][2]);
        ctx.fillStyle = ctx.strokeStyle = passes[p][0]; ctx.lineWidth = TRAIT * 2;
        nappe(); ctx.stroke(); ctx.fill();
        for (i = 0; i < coulures.length; i++) { coulure(coulures[i], "stroke"); coulure(coulures[i], "fill"); }
        for (k = 0; k < gouttes.length; k++) { goutte(gouttes[k]); ctx.stroke(); ctx.fill(); }
        ctx.restore();
      }
      // 3. les couleurs, d'un seul tenant
      for (i = 0; i < n; i++) { ctx.fillStyle = th.couleurs[i]; bandeNappe(i); ctx.fill(); }
      for (i = 0; i < coulures.length; i++) { ctx.fillStyle = th.couleurs[coulures[i].bande]; coulure(coulures[i], "fill"); }
      for (k = 0; k < gouttes.length; k++) { ctx.fillStyle = th.couleurs[gouttes[k].bande]; goutte(gouttes[k]); ctx.fill(); }
      // 4. filets d'encre ondulés entre les couleurs
      ctx.strokeStyle = th.encre; ctx.lineWidth = FILET;
      for (var j = 1; j < n; j++) {
        var pts = descente(j); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      }
      // 5. reflets de peinture mouillée : un trait le long de la vague, un le long de chaque coulure
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = o.reflet || 5;
      for (i = 0; i < n; i++) {
        var x0 = larg * i + 34, x1 = larg * i + larg * 0.42;
        ctx.beginPath(); ctx.moveTo(x0, nappeY(x0) - 20);
        for (var x = x0 + 12; x <= x1; x += 12) ctx.lineTo(x, nappeY(x) - 20);
        ctx.stroke();
      }
      for (i = 0; i < coulures.length; i++) {
        c = coulures[i]; var L = longueur(c), xr = c.x - c.w * 0.22, y1 = nappeY(c.x) + 26, y2 = L - c.w * 0.75;
        if (y2 > y1 + 10) { ctx.beginPath(); ctx.moveTo(xr, y1); ctx.lineTo(xr, y2); ctx.stroke(); }
      }
    }
    return { peindre: peindre };
  }
  return { creer: creer };
})();
