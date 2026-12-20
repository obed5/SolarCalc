// Maquettes de la synthèse retenue « Planche Vive » (DIR-03 + DIR-04 + DIR-06). Image conceptuelle, données fictives.
// Usage : node docs/vidr-assets/mockups/build-decision.mjs → écrit decision-*.html dans ce dossier.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));
const tokensCss = readFileSync(process.argv[2], 'utf8'); // tokens.css généré depuis docs/tokens.json

const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Chivo:wght@400;500;700;800&family=Chivo+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap" rel="stylesheet">';

const load = [0.4, 0.4, 0.35, 0.35, 0.4, 0.6, 0.9, 1.1, 1.3, 1.4, 1.5, 1.6, 1.5, 1.4, 1.4, 1.3, 1.2, 1.1, 1.0, 0.9, 0.8, 0.6, 0.5, 0.45];
const pv = Array.from({ length: 24 }, (_, h) => (h < 6 || h > 18 ? 0 : +(5.2 * Math.sin(((h - 6) / 12) * Math.PI)).toFixed(2)));

function profile(w, h, area = false) {
    const max = 5.5, bw = (w - 34) / 24, base = h - 16;
    let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Chivo Mono" font-size="9">`;
    [0, 2.5, 5].forEach((t) => {
        const y = base - (t / max) * (base - 6);
        s += `<line x1="34" x2="${w}" y1="${y}" y2="${y}" stroke="var(--color-grid)" stroke-width="1"/><text x="0" y="${y + 3}" fill="var(--color-annotation)">${String(t).replace('.', ',')} kW</text>`;
    });
    if (area) {
        const pts = pv.map((v, i) => `${34 + i * bw + bw / 2},${base - (v / max) * (base - 6)}`).join(' ');
        s += `<polygon points="34,${base} ${pts} ${34 + 23.5 * bw},${base}" fill="var(--color-energy-pv)" opacity=".18"/><polyline points="${pts}" fill="none" stroke="var(--color-energy-pv)" stroke-width="2"/>`;
    }
    load.forEach((v, i) => {
        const x = 34 + i * bw + 2;
        const lh = (v / max) * (base - 6);
        if (!area) {
            const ph = (pv[i] / max) * (base - 6);
            if (ph) s += `<rect x="${x}" y="${base - ph}" width="${(bw - 4) / 2}" height="${ph}" fill="var(--color-energy-pv)"/>`;
            s += `<rect x="${x + (bw - 4) / 2}" y="${base - lh}" width="${(bw - 4) / 2}" height="${lh}" fill="var(--color-energy-load)"/>`;
        } else s += `<rect x="${x}" y="${base - lh}" width="${bw - 4}" height="${lh}" fill="var(--color-energy-load)"/>`;
        if (i % 6 === 0) s += `<text x="${x}" y="${h - 3}" fill="var(--color-annotation)">${String(i).padStart(2, '0')} h</text>`;
    });
    return s + '</svg>';
}

const base = `*{box-sizing:border-box;margin:0;padding:0}html,body{overflow:hidden}
body{font-family:var(--font-body);background:var(--color-canvas);color:var(--color-text);font-size:14px}
.mono{font-family:var(--font-mono);font-size:10.5px;letter-spacing:.05em;color:var(--color-annotation);text-transform:uppercase}
.grid-bg{background-image:linear-gradient(var(--color-grid) 1px,transparent 1px),linear-gradient(90deg,var(--color-grid) 1px,transparent 1px);background-size:20px 20px}
.btn{display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:13px;padding:9px 14px;border-radius:var(--radius-control)}
.btn.primary{background:var(--color-action);color:var(--color-action-text)}
.btn.ghost{border:1px solid var(--color-border);color:var(--color-text)}`;

const header = (active) => `<header style="height:56px;display:flex;align-items:center;gap:6px;padding:0 20px;border-bottom:1px solid var(--color-border);background:var(--color-surface-sunken)">
<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-action)" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
<b style="font-size:16px;font-weight:800;margin:0 18px 0 6px">SolarCalc</b>
${['Tableau de bord', 'Études ▾', 'Ventes ▾', 'Ressources ▾', 'Administration'].map((n, i) => `<a style="font-size:13px;padding:8px 11px;border-radius:4px;${i === active ? 'background:var(--color-surface-raised);color:var(--color-text);font-weight:700' : 'color:var(--color-text-muted)'}">${n}</a>`).join('')}
<span class="mono" style="margin-left:auto;border:1px solid var(--color-border);padding:6px 10px;border-radius:4px">Ctrl K · Rechercher</span>
<span class="mono" style="border:1px solid var(--color-border);padding:6px 10px;border-radius:4px">☼ Plein jour</span>
<span style="width:30px;height:30px;border-radius:50%;background:var(--color-surface-raised);display:grid;place-items:center;font-size:12px;font-weight:700">KO</span></header>`;

/* A — Poste d'ingénierie (thème Planche) */
const A = `<!doctype html><html lang="fr" data-theme="dark"><head><meta charset="utf-8"><title>Planche Vive — poste d'ingénierie</title>${FONTS}<style>${tokensCss}${base}
html,body{width:1280px;height:800px}
main{display:grid;grid-template-columns:1fr var(--layout-cartouche);height:744px}
.sheet{padding:18px 22px;border-right:1.5px solid var(--color-border-strong)}
.tabs{display:flex;gap:0;border-bottom:1px solid var(--color-border);margin-top:12px}.tabs a{font-size:13px;padding:8px 14px;color:var(--color-text-muted)}.tabs a.on{color:var(--color-text);font-weight:700;box-shadow:inset 0 -2px 0 var(--color-action)}
.cell{border-bottom:1px solid var(--color-border);padding:11px 14px}
.fig{font-size:var(--text-figure);font-weight:800;letter-spacing:-.02em;line-height:1}
.st{display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:5px 0}
.ok{color:var(--color-success)}.warn{color:var(--color-warning)}
@keyframes flow{to{stroke-dashoffset:-22}}.f{stroke-dasharray:6 5;animation:flow var(--duration-flow) linear infinite}</style></head><body>
${header(1)}
<main><section class="sheet grid-bg">
<div style="display:flex;justify-content:space-between;align-items:end"><div><div class="mono">Planche 02 / 06 · Champ PV & conversion</div><h1 style="font-size:26px;font-weight:800;letter-spacing:-.02em;margin-top:4px">Centre de santé Kasapa</h1></div>
<div style="display:flex;gap:8px"><a class="btn ghost">Relancer le calcul</a><a class="btn primary">Valider l'étude</a></div></div>
<div class="tabs">${['1 Bilan', '2 Champ PV', '3 Batteries', '4 Compatibilité', '5 Rentabilité', '6 Schéma'].map((t, i) => `<a class="${i === 1 ? 'on' : ''}">${t}</a>`).join('')}</div>
<svg width="900" height="300" viewBox="0 0 900 300" font-family="Chivo Mono" font-size="11" fill="none" stroke="var(--color-text)" stroke-width="1.5" style="margin-top:10px">
${[0, 1].map((r) => [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${20 + i * 40}" y="${30 + r * 96}" width="32" height="50"/><path d="M${20 + i * 40} ${48 + r * 96} l32 -9"/>`).join('')).join('')}
<text x="20" y="98" fill="var(--color-annotation)" stroke="none">CHAÎNE 1 · 7 × 450 WC · VOC −10 °C 345 V</text>
<text x="20" y="194" fill="var(--color-annotation)" stroke="none">CHAÎNE 2 · 7 × 450 WC</text>
<path class="f" d="M300 55 H400 V110" stroke="var(--color-energy-pv)" stroke-width="2.5"/><path class="f" d="M300 151 H400 V130" stroke="var(--color-energy-pv)" stroke-width="2.5"/>
<rect x="400" y="95" width="130" height="56"/><text x="414" y="118" stroke="none" fill="var(--color-text)">ONDULEUR HYBRIDE</text><text x="414" y="136" stroke="none" fill="var(--color-annotation)">8 KW · 48 V · MPPT ×2</text>
<path class="f" d="M465 151 V215" stroke="var(--color-energy-storage)" stroke-width="2.5"/><rect x="420" y="215" width="90" height="40"/><path d="M438 226v18M452 230v10M466 226v18M480 230v10"/><text x="522" y="240" stroke="none" fill="var(--color-annotation)">3 × 5,12 KWH · BMS 3 × 100 A</text>
<path class="f" d="M530 123 H660" stroke="var(--color-energy-load)" stroke-width="2.5"/><rect x="660" y="100" width="110" height="46"/><text x="676" y="127" stroke="none" fill="var(--color-text)">TGBT 230 V</text>
<g stroke="var(--color-annotation)" stroke-width="1"><path d="M20 282 H292 M20 274 v16 M292 274 v16" stroke-dasharray="2 3"/><path d="M400 282 H770 M400 274 v16 M770 274 v16" stroke-dasharray="2 3"/></g>
<text x="60" y="275" stroke="none" fill="var(--color-annotation)">6 300 WC INSTALLÉS ≥ 5 980 REQUIS</text><text x="470" y="275" stroke="none" fill="var(--color-annotation)">CRÊTE 16 KW ≥ DÉMARRAGE 7,85 KW</text>
<g transform="translate(795 20)" font-size="10"><text fill="var(--color-annotation)" stroke="none">LÉGENDE</text>${[['PV', 'pv'], ['Stockage', 'storage'], ['Charges', 'load']].map(([l, k], i) => `<path d="M0 ${18 + i * 16} h18" stroke="var(--color-energy-${k})" stroke-width="2.5" stroke-dasharray="6 3"/><text x="24" y="${22 + i * 16}" stroke="none" fill="var(--color-text)">${l}</text>`).join('')}</g></svg>
<div style="display:flex;justify-content:space-between;margin-top:4px"><span class="mono">Profil 24 h · charge / production</span><span class="mono">■ PV ■ charge</span></div>
${profile(900, 150)}
</section>
<aside style="background:var(--color-surface);display:flex;flex-direction:column">
<div class="cell"><div class="mono">Projet · SC-2026-014</div><div style="font-weight:700;margin-top:3px">ASBL Kasapa Santé</div><div style="font-size:12px;color:var(--color-text-muted)">Lubumbashi, Haut-Katanga</div></div>
<div class="cell"><div class="mono" style="margin-bottom:4px">Index de l'étude</div>${[['Bilan énergétique', 'PASS', 'ok'], ['Champ PV', 'PASS', 'ok'], ['Batteries', 'PASS', 'ok'], ['Compatibilité', 'PASS', 'ok'], ['Rentabilité', 'PASS', 'ok'], ['Devis DEV-0031', 'WARN', 'warn']].map(([t, s, c]) => `<div class="st"><span>${t}</span><span class="mono ${c}" style="font-weight:600">${s}</span></div>`).join('')}</div>
<div class="cell"><div class="mono">Champ PV</div><span class="fig">6,30</span> <span class="mono">kWc</span></div>
<div class="cell"><div class="mono">Stockage utile</div><span class="fig">15,4</span> <span class="mono">kWh</span></div>
<div class="cell" style="border:0"><div class="mono">Révision</div><div style="font-size:12px;margin-top:3px">Run v2 · 20/12/2026 · norme NF C 15-100</div></div>
<div style="margin-top:auto;padding:14px;background:var(--color-action);color:var(--color-action-text)"><div class="mono" style="color:inherit">Devis TTC</div><div class="fig">9 840 $</div><div style="font-size:12px;font-family:var(--font-mono)">≈ 27 552 000 CDF · retour 4 a 7 m</div></div></aside></main></body></html>`;

/* B — Présentation client (thème Papier, registre éditorial) */
const B = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Planche Vive — présentation client</title>${FONTS}<style>${tokensCss}${base}
html,body{width:1280px;height:800px}
.wrap{display:grid;grid-template-columns:1fr 300px;gap:44px;padding:24px 48px}
.k{font-family:var(--font-mono);font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--color-kicker)}
h1{font-family:var(--font-editorial);font-weight:400;font-size:var(--text-headline);line-height:1.02}
.nums b{font-family:var(--font-editorial);font-weight:400;font-size:42px;display:block;line-height:1}</style></head><body>
${header(2)}
<div style="display:flex;gap:8px;align-items:center;padding:12px 48px;border-bottom:1px solid var(--color-border)"><span class="mono">Devis DEV-2026-0031 · Envoyé</span><span style="margin-left:auto;display:flex;gap:8px"><a class="btn ghost">Vue ingénieur</a><a class="btn ghost">Télécharger le PDF</a><a class="btn primary">Convertir en facture</a></span></div>
<div class="wrap"><section><div class="k">Proposition · Centre de santé Kasapa · Lubumbashi</div>
<h1 style="margin-top:10px">L'électricité du centre, <i>jour et nuit,</i><br>sans groupe électrogène.</h1>
<p style="font-family:var(--font-editorial);font-size:19px;line-height:1.45;color:var(--color-text-muted);margin-top:14px;max-width:660px">Un champ de 6,3 kWc et 15,4 kWh de stockage couvrent les 18,4 kWh consommés chaque jour, réfrigérateur de vaccins compris.</p>
<div class="nums" style="display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin-top:22px;border-top:1.5px solid var(--color-border-strong);padding-top:12px">${[['18,4', 'kWh/jour consommés'], ['6,30', 'kWc de panneaux'], ['15,4', 'kWh de batteries'], ['8', 'kW d\'onduleur']].map(([v, l]) => `<div><b>${v}</b><span style="font-size:13px;color:var(--color-text-muted)">${l}</span></div>`).join('')}</div>
<div style="display:flex;justify-content:space-between;margin-top:20px"><span class="k" style="color:var(--color-text)">Figure 1 — une journée type</span><span style="font-size:12px;color:var(--color-text-muted)">Production solaire (aire) et consommation horaire (barres)</span></div>
${profile(820, 170, true)}</section>
<aside style="border-left:1px solid var(--color-border);padding-left:26px"><div class="k">Investissement</div><div style="font-family:var(--font-editorial);font-size:46px;line-height:1;margin-top:6px">9 840 $</div><div style="font-size:13px;color:var(--color-text-muted)">TTC · ≈ 27 552 000 CDF</div>
<div style="font-family:var(--font-editorial);font-style:italic;font-size:21px;line-height:1.3;margin-top:18px">Retour sur investissement estimé en 4 ans et 7 mois.</div>
<div style="font-size:11px;color:var(--color-text-muted);margin-top:6px">Hypothèses : gasoil 1,45 $/L, groupe 0,35 L/kWh — modifiables dans l'onglet Rentabilité.</div>
<div class="k" style="margin-top:22px;color:var(--color-text)">Ce que nous avons vérifié</div>
${[['✓', 'Panneaux suffisants pour le besoin', 'success'], ['✓', 'Batteries suffisantes pour la nuit', 'success'], ['✓', 'Onduleur supporte les démarrages', 'success'], ['!', 'Étude recalculée après l\'envoi du devis', 'warning']].map(([i, t, c]) => `<div style="display:flex;gap:10px;font-size:13px;padding:8px 0;border-bottom:1px solid var(--color-border)"><b style="color:var(--color-${c})">${i}</b>${t}</div>`).join('')}
<div style="margin-top:16px;font-size:12px;color:var(--color-text-muted)">Acompte demandé : 50 % · 4 920 $</div></aside></div></body></html>`;

/* C — Terrain, téléphone en thème Papier « Plein jour » */
const C = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Planche Vive — mobile Plein jour</title>${FONTS}<style>${tokensCss}${base}
html,body{width:390px;height:800px}
.top{background:var(--color-surface-sunken);padding:14px 16px;border-bottom:1.5px solid var(--color-border-strong)}
.card{border:1.5px solid var(--color-border-strong);border-radius:var(--radius-surface);padding:12px 14px;margin:12px 16px 0;background:var(--color-surface)}
.adj{display:flex;justify-content:space-between;align-items:center}.adj span{width:48px;height:48px;border:1.5px solid var(--color-border-strong);border-radius:4px;display:grid;place-items:center;font-size:24px;font-weight:800}
.tabs{position:absolute;bottom:0;left:0;right:0;height:64px;border-top:1px solid var(--color-border);display:flex;background:var(--color-surface)}.tabs div{flex:1;display:grid;place-items:center;font-size:12px;color:var(--color-text-muted)}.tabs .on{color:var(--color-text);font-weight:700;box-shadow:inset 0 3px 0 var(--color-action)}</style></head><body style="position:relative">
<div class="top"><div class="mono">Dimensionnement rapide · étape 4 / 4</div><div style="font-size:20px;font-weight:800;margin-top:3px">Centre de santé Kasapa</div></div>
<div style="padding:14px 16px 0"><div class="mono">Besoin estimé</div><div style="font-size:40px;font-weight:800;letter-spacing:-.02em">18,4 <span style="font-size:17px">kWh/jour</span></div></div>
<div class="card"><div class="adj"><div><div class="mono">Panneaux 450 Wc</div><b style="font-size:24px">14</b> <span style="border:0;width:auto;height:auto;font-size:13px;font-weight:500">= 6,3 kWc</span></div><div style="display:flex;gap:8px"><span>−</span><span>+</span></div></div></div>
<div class="card"><div class="adj"><div><div class="mono">Batteries 5,12 kWh</div><b style="font-size:24px">3</b> <span style="border:0;width:auto;height:auto;font-size:13px;font-weight:500">= 15,4 kWh</span></div><div style="display:flex;gap:8px"><span>−</span><span>+</span></div></div></div>
<div class="card" style="display:flex;justify-content:space-between"><span class="mono">Compatibilité</span><span class="mono" style="color:var(--color-success);font-weight:600">PASS · 4 / 4</span></div>
<div class="card" style="background:var(--color-action);color:var(--color-action-text);border-color:var(--color-action)"><div class="mono" style="color:inherit">Prix TTC</div><div style="font-size:32px;font-weight:800">9 840 $</div><div style="font-family:var(--font-mono);font-size:11px">27 552 000 CDF · retour 4 a 7 m</div></div>
<a class="btn primary" style="position:absolute;left:16px;right:16px;bottom:78px;justify-content:center;font-size:16px;padding:15px">Créer le devis</a>
<div class="tabs"><div>Accueil</div><div class="on">Rapide</div><div>Projets</div><div>Devis</div><div>Plus</div></div></body></html>`;

for (const [n, html] of [['decision-a-planche', A], ['decision-b-papier', B], ['decision-c-mobile', C]]) {
    const f = join(OUT, `${n}.html`);
    writeFileSync(f, html, 'utf8');
    console.log(f);
}
