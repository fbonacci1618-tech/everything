/* Petit générateur de PDF (sans bibliothèque externe) pour les devis. */
"use strict";
const PDF = (() => {
  const W1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94,
    0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E,
    0x0178: 0x9F, 0x202F: 0x20, 0x2009: 0x20, 0x00A0: 0x20 };
  function enc(s) {
    let o = "";
    for (const ch of String(s ?? "")) {
      const c = ch.codePointAt(0);
      const b = W1252[c] ?? ((c < 256 && !(c >= 0x80 && c < 0xA0)) ? c : 0x3F);
      const x = String.fromCharCode(b);
      o += (x === "(" || x === ")" || x === "\\") ? "\\" + x : x;
    }
    return o;
  }
  /* Largeur approximative du texte (police Helvetica), en points. */
  function largeur(s, taille, gras) {
    let t = 0;
    for (const ch of String(s ?? "")) {
      if (ch === " " || ch === " " || ch === " ") t += 278;
      else if ("ijl.,;:!'|".includes(ch)) t += 240;
      else if ("ftrI()[]-/".includes(ch)) t += 333;
      else if ("mwMW%@Œœ".includes(ch)) t += 860;
      else if (ch >= "0" && ch <= "9") t += 556;
      else if (ch >= "A" && ch <= "Z" || "ÉÈÀÇÂÊÎÔÛ".includes(ch)) t += 700;
      else t += 540;
    }
    return t * taille / 1000 * (gras ? 1.06 : 1);
  }
  function couper(s, max, taille, gras) {
    const lignes = [];
    for (const para of String(s ?? "").split(/\n/)) {
      let l = "";
      for (const mot of para.split(/\s+/)) {
        const essai = l ? l + " " + mot : mot;
        if (l && largeur(essai, taille, gras) > max) { lignes.push(l); l = mot; } else l = essai;
      }
      lignes.push(l);
    }
    return lignes;
  }
  const rgb = c => c.map(v => (v / 255).toFixed(3)).join(" ");
  const latin1 = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };

  class Doc {
    constructor() { this.pages = []; this.nouvellePage(); }
    nouvellePage() { this.c = []; this.pages.push(this.c); }
    texte(x, y, s, taille = 10, gras = false, couleur = [0, 0, 0]) {
      this.c.push(`${rgb(couleur)} rg BT /${gras ? "F2" : "F1"} ${taille} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${enc(s)}) Tj ET`);
    }
    texteD(xd, y, s, taille = 10, gras = false, couleur) { this.texte(xd - largeur(s, taille, gras), y, s, taille, gras, couleur); }
    poly(pts, couleur) { this.c.push(`${rgb(couleur)} rg ` + pts.map(([x, y], i) => `${x.toFixed(2)} ${y.toFixed(2)} ${i ? "l" : "m"}`).join(" ") + " h f"); }
    rect(x, y, w, h, couleur) { this.c.push(`${rgb(couleur)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); }
    cadre(x, y, w, h, couleur, ep = 0.8) { this.c.push(`${rgb(couleur)} RG ${ep} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`); }
    trait(x1, y1, x2, y2, couleur, ep = 0.5) { this.c.push(`${rgb(couleur)} RG ${ep} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`); }
    image(x, y, w, h) { this.c.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im1 Do Q`); }
    construire(img) {
      const objs = [null, null];
      const ajout = parts => { objs.push(parts); return objs.length; };
      ajout(["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"]);
      ajout(["<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"]);
      const imgId = img ? ajout([`<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`, img.bytes, "\nendstream"]) : 0;
      const kids = [];
      for (const c of this.pages) {
        const s = c.join("\n");
        const cid = ajout([`<< /Length ${s.length} >>\nstream\n${s}\nendstream`]);
        kids.push(ajout([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${imgId ? ` /XObject << /Im1 ${imgId} 0 R >>` : ""} >> /Contents ${cid} 0 R >>`]));
      }
      objs[0] = ["<< /Type /Catalog /Pages 2 0 R >>"];
      objs[1] = [`<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`];
      const morceaux = [], offs = []; let off = 0;
      const pousser = p => { const b = typeof p === "string" ? latin1(p) : p; morceaux.push(b); off += b.length; };
      pousser("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
      objs.forEach((parts, i) => { offs.push(off); pousser(`${i + 1} 0 obj\n`); parts.forEach(pousser); pousser("\nendobj\n"); });
      const xref = off;
      pousser(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
      pousser(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
      const out = new Uint8Array(off); let p = 0;
      for (const m of morceaux) { out.set(m, p); p += m.length; }
      return out;
    }
  }
  return { Doc, largeur, couper };
})();
