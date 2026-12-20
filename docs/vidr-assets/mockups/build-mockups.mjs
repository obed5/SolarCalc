// Génère les maquettes HTML/CSS (Images conceptuelles) des directions artistiques VIDR de SolarCalc.
// Usage : node docs/vidr-assets/mockups/build-mockups.mjs  → écrit dir-XX-<slug>.html dans ce dossier.
// Données fictives de démonstration (aucun client réel).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = dirname(fileURLToPath(import.meta.url));

const load = [0.4, 0.4, 0.35, 0.35, 0.4, 0.6, 0.9, 1.1, 1.3, 1.4, 1.5, 1.6, 1.5, 1.4, 1.4, 1.3, 1.2, 1.1, 1.0, 0.9, 0.8, 0.6, 0.5, 0.45];
const pv = Array.from({ length: 24 }, (_, h) => (h < 6 || h > 18 ? 0 : +(5.2 * Math.sin(((h - 6) / 12) * Math.PI)).toFixed(2)));
const D = {
    ref: 'SC-2026-014',
    project: 'Centre de santé Kasapa',
    client: 'ASBL Kasapa Santé',
    city: 'Lubumbashi, Haut-Katanga',
    kpi: [
        { k: 'Consommation', v: '18,4', u: 'kWh/j', s: 'pointe 7 850 W' },
        { k: 'Champ PV', v: '6,30', u: 'kWc', s: '14 × 450 Wc' },
        { k: 'Stockage', v: '15,4', u: 'kWh', s: '3 × 5,12 kWh · 48 V' },
        { k: 'Onduleur', v: '8', u: 'kW', s: 'crête 16 kW' },
    ],
    quote: { usd: '9 840', cdf: '27 552 000', ref: 'DEV-2026-0031' },
    payback: '4 ans 7 mois',
    checks: [
        { s: 'ok', t: 'Champ PV : 6 300 Wc chiffrés pour 5 980 Wc requis' },
        { s: 'ok', t: 'Stockage : 15,4 kWh pour 14,1 kWh requis' },
        { s: 'ok', t: 'Onduleur : crête 16 kW ≥ pointe de démarrage 7,85 kW' },
        { s: 'warn', t: 'Étude recalculée après la dernière mise à jour du devis' },
    ],
    steps: ['Bilan', 'Champ PV', 'Batteries', 'Compatibilité', 'Rentabilité', 'Devis'],
    nav: ['Tableau de bord', 'Clients', 'Projets', 'Dimensionnement rapide', 'Catalogue', 'Devis', 'Factures', 'Rapports'],
};

const fonts = (q) => `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${q}&display=swap" rel="stylesheet">`;
const page = (title, head, css, body) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${title} — Image conceptuelle SolarCalc</title>${head}<style>*{box-sizing:border-box;margin:0;padding:0}html,body{width:1280px;height:800px;overflow:hidden}${css}</style></head><body>${body}</body></html>`;

/** Barres horaires charge/production en SVG. */
function chart({ w = 520, h = 150, loadC, pvC, gap = 3, radius = 0, axis = '#999', font = 'inherit', labels = true, pvArea = false }) {
    const max = 5.5;
    const bw = (w - 30) / 24;
    let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${font}" font-size="9">`;
    const base = h - 16;
    if (pvArea) {
        const pts = pv.map((v, i) => `${30 + i * bw + bw / 2},${base - (v / max) * (base - 8)}`).join(' ');
        s += `<polygon points="30,${base} ${pts} ${30 + 23 * bw + bw / 2},${base}" fill="${pvC}" opacity=".22"/><polyline points="${pts}" fill="none" stroke="${pvC}" stroke-width="2"/>`;
    }
    load.forEach((v, i) => {
        const x = 30 + i * bw + gap / 2;
        if (!pvArea) {
            const ph = (pv[i] / max) * (base - 8);
            if (ph > 0) s += `<rect x="${x}" y="${base - ph}" width="${(bw - gap) / 2}" height="${ph}" rx="${radius}" fill="${pvC}"/>`;
        }
        const lh = (v / max) * (base - 8);
        s += `<rect x="${pvArea ? x : x + (bw - gap) / 2}" y="${base - lh}" width="${pvArea ? bw - gap : (bw - gap) / 2}" height="${lh}" rx="${radius}" fill="${loadC}"/>`;
        if (labels && i % 6 === 0) s += `<text x="${x}" y="${h - 3}" fill="${axis}">${String(i).padStart(2, '0')} h</text>`;
    });
    s += `<line x1="30" x2="${w}" y1="${base}" y2="${base}" stroke="${axis}" stroke-width=".6"/>`;
    [0, 2.5, 5].forEach((t) => (s += `<text x="0" y="${base - (t / max) * (base - 8) + 3}" fill="${axis}">${t} kW</text>`));
    return s + '</svg>';
}

const ico = (d, c = 'currentColor', sw = 1.6, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    bat: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 11v2M7 10v4M11 10v4"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    home: '<path d="M3 11 12 4l9 7v9H3z"/><path d="M9 20v-6h6v6"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    doc: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    alert: '<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1-1.6-1.5-3-1.5-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4.5 0 1.3-1.3 2.3-3 2.3-1.5 0-2.7-.6-3.2-1.7M12 6v1.5M12 16.5V18"/>',
};

const directions = [];

/* 01 — COURBE DE CHARGE : suisse typographique, table-first, navigation haute, rayon 0 */
directions.push({
    slug: 'courbe-de-charge',
    html: page('Courbe de Charge', fonts('family=Schibsted+Grotesk:wght@400;500;700;800&family=Martian+Mono:wght@400;600'),
        `body{font-family:'Schibsted Grotesk';background:#FFFFFF;color:#111111}
        header{height:56px;border-bottom:2px solid #111;display:flex;align-items:center;padding:0 28px;gap:28px}
        .logo{font-weight:800;font-size:18px;letter-spacing:-.02em}.logo b{background:#F2C200;padding:0 4px}
        nav a{font-size:13px;margin-right:18px;color:#555;text-decoration:none}nav a.on{color:#111;font-weight:700;border-bottom:3px solid #F2C200;padding-bottom:16px}
        .mono{font-family:'Martian Mono';font-size:10.5px;letter-spacing:.02em}
        main{padding:22px 28px;display:grid;grid-template-columns:1fr 330px;gap:28px}
        h1{font-size:34px;font-weight:800;letter-spacing:-.03em;line-height:1}
        .kpis{display:grid;grid-template-columns:repeat(4,1fr);border-top:2px solid #111;border-bottom:1px solid #111;margin:18px 0}
        .kpi{padding:12px 14px 14px;border-right:1px solid #DDD}.kpi:last-child{border:0}.kpi .v{font-size:40px;font-weight:800;letter-spacing:-.04em}.kpi .u{font-size:14px;font-weight:500;margin-left:3px}
        table{width:100%;border-collapse:collapse;font-size:12.5px}th{text-align:left;font-family:'Martian Mono';font-size:9.5px;text-transform:uppercase;color:#666;border-bottom:1px solid #111;padding:6px 8px}td{padding:7px 8px;border-bottom:1px solid #E5E5E5}td.n{text-align:right;font-variant-numeric:tabular-nums}
        .side h3{font-family:'Martian Mono';font-size:10px;text-transform:uppercase;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:10px}
        .chk{display:flex;gap:8px;font-size:12px;padding:6px 0;border-bottom:1px solid #EEE}.dot{width:10px;height:10px;margin-top:3px;flex:none}
        .total{background:#111;color:#fff;padding:16px;margin-top:18px}.total .v{font-size:36px;font-weight:800;letter-spacing:-.03em}
        .btn{display:inline-block;background:#F2C200;color:#111;font-weight:700;padding:10px 16px;font-size:13px;margin-top:12px}`,
        `<header><div class="logo">Solar<b>Calc</b></div><nav>${D.nav.slice(0, 7).map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${n}</a>`).join('')}</nav><span class="mono" style="margin-left:auto">⌘K Rechercher</span></header>
        <main><section><div class="mono" style="color:#666">${D.ref} · ${D.city.toUpperCase()}</div><h1 style="margin-top:6px">${D.project}</h1>
        <div class="kpis">${D.kpi.map((k) => `<div class="kpi"><div class="mono" style="color:#666">${k.k.toUpperCase()}</div><div><span class="v">${k.v}</span><span class="u">${k.u}</span></div><div style="font-size:11px;color:#666">${k.s}</div></div>`).join('')}</div>
        <div style="display:flex;justify-content:space-between;align-items:end"><div class="mono">PROFIL HORAIRE — CHARGE / PRODUCTION</div><div class="mono" style="color:#666">■ charge ■ PV</div></div>
        ${chart({ w: 860, h: 150, loadC: '#111', pvC: '#F2C200', gap: 4, axis: '#888', font: 'Martian Mono' })}
        <table style="margin-top:10px"><tr><th>Module</th><th>Version</th><th>Statut</th><th style="text-align:right">Résultat clé</th></tr>
        <tr><td>Bilan énergétique</td><td class="mono">v3</td><td>Valide</td><td class="n">18,42 kWh/j</td></tr><tr><td>Dimensionnement PV</td><td class="mono">v2</td><td>Valide</td><td class="n">5 980 Wc requis</td></tr><tr><td>Batteries</td><td class="mono">v2</td><td>Valide</td><td class="n">14,1 kWh bruts</td></tr><tr><td>Compatibilité</td><td class="mono">v1</td><td>Avec réserves</td><td class="n">7 × 2 chaînes</td></tr></table></section>
        <aside class="side"><h3>Cohérence devis ↔ étude</h3>${D.checks.map((c) => `<div class="chk"><span class="dot" style="background:${c.s === 'ok' ? '#111' : '#F2C200'};${c.s === 'ok' ? '' : 'outline:1px solid #111'}"></span>${c.t}</div>`).join('')}
        <div class="total"><div class="mono" style="color:#BBB">DEVIS ${D.quote.ref} · TTC</div><div class="v">${D.quote.usd} USD</div><div class="mono" style="color:#BBB">≈ ${D.quote.cdf} CDF</div></div>
        <div style="margin-top:14px;font-size:13px">Retour sur investissement <b style="font-size:20px;display:block">${D.payback}</b></div><a class="btn">Convertir en facture →</a></aside></main>`),
});

/* 02 — HARMATTAN : organique chaud, sidebar sable, arc solaire signature, cartes douces */
directions.push({
    slug: 'harmattan',
    html: page('Harmattan', fonts('family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=Literata:opsz,wght@7..72,400;7..72,600'),
        `body{font-family:'Literata';background:#F3EBDD;color:#2A2320;display:flex}
        aside{width:236px;background:#E9DCC6;padding:22px 16px;height:800px}
        .logo{font-family:'Bricolage Grotesque';font-weight:800;font-size:22px;color:#B4532A;display:flex;gap:8px;align-items:center}
        aside a{display:flex;gap:10px;align-items:center;font-family:'Bricolage Grotesque';font-size:14px;padding:9px 12px;border-radius:999px;margin-top:4px;color:#5B4A3E}aside a.on{background:#B4532A;color:#FFF7EC}
        main{flex:1;padding:26px 30px}
        h1{font-family:'Bricolage Grotesque';font-weight:800;font-size:30px;color:#23264A}.sub{font-size:13px;color:#7A6656}
        .row{display:grid;grid-template-columns:330px 1fr;gap:20px;margin-top:20px}
        .card{background:#FFF9F0;border-radius:22px;padding:20px;box-shadow:0 1px 0 #E3D3BB}
        .k{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}.k div{background:#F6ECDD;border-radius:16px;padding:12px}.k b{font-family:'Bricolage Grotesque';font-size:24px;color:#23264A;display:block}
        .chk{display:flex;gap:10px;font-size:12.5px;padding:7px 0}.pill{font-family:'Bricolage Grotesque';font-size:11px;padding:3px 10px;border-radius:999px}
        .btn{background:#23264A;color:#FFF7EC;font-family:'Bricolage Grotesque';font-weight:600;padding:11px 18px;border-radius:999px;font-size:14px;display:inline-block}`,
        `<aside><div class="logo">${ico(I.sun, '#B4532A', 2, 26)}SolarCalc</div><div style="margin-top:26px">${D.nav.map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${ico([I.grid, I.user, I.home, I.bolt, I.bat, I.doc, I.coin, I.doc][i], i === 2 ? '#FFF7EC' : '#8A6F5B')}${n}</a>`).join('')}</div></aside>
        <main><div style="display:flex;justify-content:space-between"><div><div class="sub">${D.client} · ${D.city}</div><h1>${D.project}</h1></div><div><a class="btn">Envoyer le devis au client</a></div></div>
        <div class="row"><div class="card" style="text-align:center"><div class="sub">Course du soleil · production du jour</div>
        <svg width="290" height="160" viewBox="0 0 290 160"><path d="M20 150 A125 125 0 0 1 270 150" fill="none" stroke="#E3D3BB" stroke-width="14" stroke-linecap="round"/><path d="M20 150 A125 125 0 0 1 228 62" fill="none" stroke="#E0892F" stroke-width="14" stroke-linecap="round"/><circle cx="228" cy="62" r="13" fill="#F4B740" stroke="#FFF9F0" stroke-width="4"/><text x="145" y="118" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="40" fill="#23264A">26,8</text><text x="145" y="140" text-anchor="middle" font-size="12" fill="#7A6656">kWh produits / 18,4 consommés</text></svg>
        <div class="k">${D.kpi.map((k) => `<div style="text-align:left"><span class="sub">${k.k}</span><b>${k.v} <small style="font-size:13px">${k.u}</small></b><span class="sub">${k.s}</span></div>`).join('')}</div></div>
        <div style="display:grid;gap:20px"><div class="card"><div style="display:flex;justify-content:space-between"><b style="font-family:Bricolage Grotesque">Journée type du centre</b><span class="sub">charge · soleil</span></div>${chart({ w: 600, h: 160, loadC: '#23264A', pvC: '#E0892F', gap: 5, radius: 4, axis: '#9C8B7C', pvArea: true })}</div>
        <div class="card" style="display:grid;grid-template-columns:1fr 210px;gap:18px"><div><b style="font-family:Bricolage Grotesque">Le devis correspond-il à l'étude ?</b>${D.checks.map((c) => `<div class="chk"><span class="pill" style="background:${c.s === 'ok' ? '#DDEBD9;color:#2F5D3A' : '#F7DFC2;color:#8A4B12'}">${c.s === 'ok' ? 'Oui' : 'À revoir'}</span>${c.t}</div>`).join('')}</div>
        <div style="background:#23264A;color:#FFF7EC;border-radius:18px;padding:16px"><div style="font-size:12px;opacity:.8">Devis TTC</div><div style="font-family:Bricolage Grotesque;font-weight:800;font-size:28px">${D.quote.usd} $</div><div style="font-size:11px;opacity:.75">≈ ${D.quote.cdf} FC</div><div style="margin-top:12px;font-size:12px">Remboursé en <b>${D.payback}</b></div></div></div></div></div></main>`),
});

/* 03 — SALLE DE CONTRÔLE : sombre, rail + tiroir, flux d'énergie en direct, SCADA */
directions.push({
    slug: 'salle-de-controle',
    html: page('Salle de Contrôle', fonts('family=Chivo:wght@400;600;800&family=Chivo+Mono:wght@400;600'),
        `body{font-family:'Chivo';background:#0E1116;color:#E6EAF0;display:flex}
        .rail{width:60px;background:#07090C;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:18px;border-right:1px solid #1D232C}.rail .on{background:#FFB020;color:#0E1116;border-radius:8px;padding:7px}
        .drawer{width:250px;background:#12161D;border-right:1px solid #1D232C;padding:18px}
        .mono{font-family:'Chivo Mono';font-size:11px;color:#8A95A5;letter-spacing:.04em}
        main{flex:1;padding:18px 22px}
        .panel{background:#161B23;border:1px solid #232A35;border-radius:6px;padding:14px}
        .grid{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:14px}
        .k{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:14px}.k b{font-size:28px;font-weight:800;color:#fff}.k .bar{height:3px;background:#232A35;margin-top:8px}.k .bar i{display:block;height:3px}
        .item{display:flex;justify-content:space-between;padding:9px 10px;border-radius:5px;font-size:13px;margin-top:4px}.item.on{background:#1C222C;border-left:3px solid #FFB020}`,
        `<div class="rail">${ico(I.sun, '#FFB020', 2, 24)}${[I.grid, I.home, I.bolt, I.doc, I.coin].map((d, i) => `<span class="${i === 1 ? 'on' : ''}">${ico(d, i === 1 ? '#0E1116' : '#8A95A5')}</span>`).join('')}</div>
        <div class="drawer"><div class="mono">PROJETS · 24 ACTIFS</div>${['Centre de santé Kasapa', 'Hôtel Lwano', 'École Mwangeji', 'Minoterie Kipushi', 'Villa Golf 12'].map((p, i) => `<div class="item ${i === 0 ? 'on' : ''}"><span>${p}</span><span class="mono" style="color:${['#3DDC97', '#FFB020', '#3DDC97', '#FF5D5D', '#8A95A5'][i]}">●</span></div>`).join('')}
        <div class="mono" style="margin-top:22px">ÉTUDE</div>${D.steps.map((s, i) => `<div class="item"><span>${i + 1}. ${s}</span><span class="mono" style="color:${i < 5 ? '#3DDC97' : '#FFB020'}">${i < 5 ? 'OK' : 'ENV.'}</span></div>`).join('')}</div>
        <main><div style="display:flex;justify-content:space-between;align-items:center"><div><div class="mono">${D.ref} — ${D.city.toUpperCase()}</div><div style="font-size:24px;font-weight:800;margin-top:4px">${D.project}</div></div><div class="mono" style="border:1px solid #232A35;padding:8px 12px;border-radius:6px">HORS LIGNE PRÊT · SYNCHRO 14:02</div></div>
        <div class="k">${D.kpi.map((k, i) => `<div class="panel"><div class="mono">${k.k.toUpperCase()}</div><b>${k.v}</b> <span class="mono">${k.u}</span><div class="bar"><i style="width:${[78, 92, 88, 64][i]}%;background:${['#4CC9F0', '#FFB020', '#3DDC97', '#B794F6'][i]}"></i></div></div>`).join('')}</div>
        <div class="grid"><div class="panel"><div class="mono">FLUX D'ÉNERGIE — 12:00</div><svg width="470" height="230" viewBox="0 0 470 230" font-family="Chivo Mono" font-size="11">
        ${[[60, 50, 'PV', '5,2 kW', '#FFB020'], [60, 180, 'BATTERIE', '78 %', '#3DDC97'], [410, 115, 'CHARGES', '1,6 kW', '#4CC9F0']].map(([x, y, t, v, c]) => `<circle cx="${x}" cy="${y}" r="34" fill="#0E1116" stroke="${c}" stroke-width="2"/><text x="${x}" y="${y - 3}" text-anchor="middle" fill="#8A95A5">${t}</text><text x="${x}" y="${y + 13}" text-anchor="middle" fill="#fff" font-size="13">${v}</text>`).join('')}
        <circle cx="240" cy="115" r="26" fill="#1C222C" stroke="#8A95A5"/><text x="240" y="119" text-anchor="middle" fill="#E6EAF0">8 kW</text>
        <path d="M94 58 C160 60 190 100 214 108" stroke="#FFB020" stroke-width="3" fill="none" stroke-dasharray="6 5"/><path d="M266 115 H376" stroke="#4CC9F0" stroke-width="3" stroke-dasharray="6 5"/><path d="M214 124 C190 140 160 175 94 178" stroke="#3DDC97" stroke-width="3" fill="none" stroke-dasharray="6 5"/></svg></div>
        <div class="panel"><div class="mono">COHÉRENCE DEVIS ${D.quote.ref}</div>${D.checks.map((c) => `<div style="display:flex;gap:10px;font-size:12.5px;padding:8px 0;border-bottom:1px solid #232A35"><span class="mono" style="color:${c.s === 'ok' ? '#3DDC97' : '#FFB020'}">${c.s === 'ok' ? 'PASS' : 'WARN'}</span>${c.t}</div>`).join('')}
        <div style="display:flex;justify-content:space-between;margin-top:14px"><div><div class="mono">TOTAL TTC</div><div style="font-size:26px;font-weight:800">${D.quote.usd} USD</div></div><div style="text-align:right"><div class="mono">RETOUR</div><div style="font-size:18px;color:#FFB020">${D.payback}</div></div></div></div>
        <div class="panel" style="grid-column:span 2"><div class="mono">CHARGE vs PRODUCTION — 24 H</div>${chart({ w: 900, h: 120, loadC: '#4CC9F0', pvC: '#FFB020', gap: 4, axis: '#5A6573', font: 'Chivo Mono' })}</div></div></main>`),
});

/* 04 — PLANCHE BLEUE : plan technique cyanotype, cotations, symboles IEC, grille millimétrée */
directions.push({
    slug: 'planche-bleue',
    html: page('Planche Bleue', fonts('family=Familjen+Grotesk:wght@400;600;700&family=Overpass+Mono:wght@400;600'),
        `body{font-family:'Familjen Grotesk';background:#0B2E59;color:#EAF2FF;background-image:linear-gradient(#ffffff0d 1px,transparent 1px),linear-gradient(90deg,#ffffff0d 1px,transparent 1px);background-size:20px 20px}
        .mono{font-family:'Overpass Mono';font-size:10.5px;letter-spacing:.05em;color:#9EC1EE}
        header{display:flex;align-items:center;gap:22px;padding:14px 26px;border-bottom:1px solid #ffffff40}
        header a{font-size:13px;color:#C8DBF5}header a.on{color:#fff;border:1px solid #fff;padding:4px 10px}
        .sheet{margin:18px 26px;border:1.5px solid #EAF2FF;display:grid;grid-template-columns:1fr 290px;height:690px}
        .draw{border-right:1.5px solid #EAF2FF;padding:16px;position:relative}
        .cart{display:grid;grid-template-rows:auto 1fr auto}
        .cell{border-bottom:1px solid #ffffff55;padding:10px 12px}
        .big{font-size:30px;font-weight:700}`,
        `<header><b style="font-size:17px">SolarCalc<span class="mono" style="margin-left:8px">ÉD. 2027</span></b>${D.nav.slice(0, 7).map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${n}</a>`).join('')}</header>
        <div class="sheet"><div class="draw"><div class="mono">PLANCHE 01 / 04 — SCHÉMA DE PRINCIPE & BILAN</div>
        <svg width="880" height="380" viewBox="0 0 880 380" font-family="Overpass Mono" font-size="11" fill="none" stroke="#EAF2FF" stroke-width="1.5">
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${40 + i * 46}" y="40" width="38" height="58"/><path d="M${40 + i * 46} 60 l38 -10"/>`).join('')}
        <text x="40" y="120" fill="#9EC1EE" stroke="none">CHAÎNE 1 — 7 × 450 Wc · Voc froid 345 V</text>
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${40 + i * 46}" y="150" width="38" height="58"/><path d="M${40 + i * 46} 170 l38 -10"/>`).join('')}
        <text x="40" y="230" fill="#9EC1EE" stroke="none">CHAÎNE 2 — 7 × 450 Wc</text>
        <path d="M362 70 H470 V120 M362 180 H470 V140"/><rect x="470" y="100" width="120" height="60"/><text x="488" y="126" stroke="none" fill="#EAF2FF">ONDULEUR</text><text x="488" y="144" stroke="none" fill="#9EC1EE">8 kW · 48 V</text>
        <path d="M530 160 V250"/><rect x="480" y="250" width="100" height="44"/><path d="M500 262 v20 M520 266 v12 M540 262 v20 M560 266 v12"/><text x="600" y="276" stroke="none" fill="#9EC1EE">3 × 5,12 kWh</text>
        <path d="M590 130 H720"/><rect x="720" y="105" width="110" height="50"/><text x="735" y="134" stroke="none" fill="#EAF2FF">TGBT 230 V</text>
        <path d="M40 330 H362" stroke-dasharray="2 3"/><path d="M40 322 v16 M362 322 v16"/><text x="160" y="350" stroke="none" fill="#9EC1EE">6 300 Wc installés</text>
        <path d="M470 330 H830" stroke-dasharray="2 3"/><path d="M470 322 v16 M830 322 v16"/><text x="600" y="350" stroke="none" fill="#9EC1EE">pointe 7 850 W ≤ crête 16 kW</text></svg>
        <div class="mono" style="margin-top:6px">PROFIL 24 H</div>${chart({ w: 880, h: 140, loadC: '#EAF2FF', pvC: '#7FB5FF', gap: 4, axis: '#9EC1EE', font: 'Overpass Mono' })}</div>
        <div class="cart"><div class="cell"><div class="mono">PROJET</div><div style="font-size:19px;font-weight:700">${D.project}</div><div class="mono">${D.ref} · ${D.city.toUpperCase()}</div></div>
        <div>${D.kpi.map((k) => `<div class="cell"><div class="mono">${k.k.toUpperCase()}</div><span class="big">${k.v}</span> <span class="mono">${k.u} — ${k.s}</span></div>`).join('')}
        <div class="cell"><div class="mono">CONTRÔLES</div>${D.checks.map((c) => `<div style="font-size:11.5px;margin-top:5px">${c.s === 'ok' ? '✓' : '△'} ${c.t}</div>`).join('')}</div></div>
        <div class="cell" style="background:#EAF2FF;color:#0B2E59;border:0"><div class="mono" style="color:#0B2E59">DEVIS ${D.quote.ref} · RÉV. B</div><div class="big">${D.quote.usd} USD</div><div class="mono" style="color:#0B2E59">≈ ${D.quote.cdf} CDF · RETOUR ${D.payback.toUpperCase()}</div></div></div></div>`),
});

/* 05 — TERRAIN : mobile d'abord, haute lisibilité au soleil, gros contrôles, barre d'onglets */
directions.push({
    slug: 'terrain',
    html: page('Terrain', fonts('family=Atkinson+Hyperlegible+Next:wght@400;600;800&family=Atkinson+Hyperlegible+Mono:wght@500'),
        `body{font-family:'Atkinson Hyperlegible Next';background:#E7ECE8;color:#0A0A0A;display:flex;gap:34px;justify-content:center;align-items:center}
        .phone{width:360px;height:740px;background:#FFFFFF;border-radius:34px;border:8px solid #0A0A0A;overflow:hidden;position:relative}
        .top{background:#0A0A0A;color:#fff;padding:18px 18px 16px}.mono{font-family:'Atkinson Hyperlegible Mono';font-size:12px}
        .steps{display:flex;gap:5px;margin-top:12px}.steps i{flex:1;height:6px;background:#3A3A3A;border-radius:3px}.steps i.on{background:#00C26E}
        .body{padding:16px}
        .big{font-size:42px;font-weight:800;letter-spacing:-.02em}
        .card{border:2px solid #0A0A0A;border-radius:16px;padding:14px;margin-top:12px}
        .adj{display:flex;align-items:center;justify-content:space-between}.adj b{font-size:26px}.adj span{width:52px;height:52px;border:2px solid #0A0A0A;border-radius:14px;display:grid;place-items:center;font-size:28px;font-weight:800}
        .cta{position:absolute;left:16px;right:16px;bottom:84px;background:#00A35C;color:#fff;text-align:center;font-weight:800;font-size:19px;padding:18px;border-radius:16px}
        .tabs{position:absolute;bottom:0;left:0;right:0;height:72px;border-top:2px solid #0A0A0A;display:flex}.tabs div{flex:1;display:grid;place-items:center;font-size:12px;font-weight:600}.tabs .on{color:#00A35C}
        .chk{display:flex;gap:10px;font-size:15px;padding:9px 0;border-bottom:1px solid #DDD}`,
        `<div class="phone"><div class="top"><div class="mono">ÉTAPE 4 / 4 · RÉSULTAT</div><div style="font-size:21px;font-weight:800;margin-top:4px">${D.project}</div><div class="steps"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i></div></div>
        <div class="body"><div class="mono" style="color:#555">BESOIN DU CLIENT</div><div class="big">18,4 <span style="font-size:20px">kWh/jour</span></div>
        <div class="card"><div class="adj"><div><div class="mono">PANNEAUX 450 Wc</div><b>14</b> <span style="border:0;width:auto;height:auto;font-size:14px;font-weight:600">= 6,3 kWc</span></div><div style="display:flex;gap:8px"><span>−</span><span>+</span></div></div></div>
        <div class="card"><div class="adj"><div><div class="mono">BATTERIES 5,12 kWh</div><b>3</b> <span style="border:0;width:auto;height:auto;font-size:14px;font-weight:600">= 15,4 kWh</span></div><div style="display:flex;gap:8px"><span>−</span><span>+</span></div></div></div>
        <div class="card" style="background:#0A0A0A;color:#fff"><div class="mono" style="color:#BBB">PRIX TTC</div><div style="font-size:34px;font-weight:800">${D.quote.usd} $</div><div class="mono" style="color:#BBB">${D.quote.cdf} FC · remboursé en ${D.payback}</div></div></div>
        <div class="cta">Créer le devis</div><div class="tabs"><div>Accueil</div><div class="on">Nouveau</div><div>Devis</div><div>Paiements</div></div></div>
        <div class="phone"><div class="top"><div class="mono">DEVIS ${D.quote.ref}</div><div style="font-size:21px;font-weight:800;margin-top:4px">Vérification</div></div>
        <div class="body">${D.checks.map((c) => `<div class="chk"><span style="flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff;background:${c.s === 'ok' ? '#00A35C' : '#E08A00'}">${c.s === 'ok' ? '✓' : '!'}</span>${c.t}</div>`).join('')}
        <div class="card"><div class="mono">ACOMPTE 50 %</div><div style="font-size:28px;font-weight:800">4 920 $</div><div style="display:flex;gap:8px;margin-top:10px">${['M-Pesa', 'Airtel', 'Orange', 'Espèces'].map((m, i) => `<span style="flex:1;text-align:center;border:2px solid #0A0A0A;border-radius:12px;padding:10px 0;font-weight:700;font-size:13px;${i === 0 ? 'background:#0A0A0A;color:#fff' : ''}">${m}</span>`).join('')}</div></div></div>
        <div class="cta" style="background:#0A0A0A">Encaisser l'acompte</div><div class="tabs"><div>Accueil</div><div>Nouveau</div><div class="on">Devis</div><div>Paiements</div></div></div>
        <div style="width:380px"><div class="mono" style="font-size:13px">CONTRASTE 15:1 · CIBLES 52 PX · PLEIN SOLEIL</div><div style="font-size:44px;font-weight:800;line-height:1.05;margin-top:10px">Chiffrer un client debout, au soleil, d'une main.</div><div style="font-size:17px;margin-top:14px;color:#333">Même application sur ordinateur : la barre d'onglets devient une colonne, les cartes passent en grille.</div></div>`),
});

/* 06 — RAPPORT D'ÉNERGIE : éditorial magazine, serif, document client imprimable */
directions.push({
    slug: 'rapport-energie',
    html: page("Rapport d'énergie", fonts('family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400&family=Figtree:wght@400;500;600'),
        `body{font-family:'Figtree';background:#F7F4EC;color:#1B2A21}
        header{display:flex;align-items:center;justify-content:space-between;padding:16px 56px;border-bottom:1px solid #D8D1BF;font-size:13px}
        header nav a{margin-left:22px;color:#58645B}header nav a.on{color:#1B2A21;font-weight:600}
        .wrap{padding:26px 56px;display:grid;grid-template-columns:1fr 300px;gap:48px}
        .kicker{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#E8742B;font-weight:600}
        h1{font-family:'Newsreader';font-weight:400;font-size:54px;line-height:1;letter-spacing:-.01em;margin-top:8px}h1 i{color:#1F3B2D}
        .lede{font-family:'Newsreader';font-size:19px;line-height:1.45;color:#3B4A40;margin-top:14px;max-width:640px}
        .nums{display:grid;grid-template-columns:repeat(4,1fr);gap:24px;margin-top:24px;border-top:1px solid #1B2A21;padding-top:14px}
        .nums b{font-family:'Newsreader';font-weight:400;font-size:44px;display:block;line-height:1}
        aside{border-left:1px solid #D8D1BF;padding-left:28px}
        .q{font-family:'Newsreader';font-size:42px}`,
        `<header><b style="font-family:Newsreader;font-size:22px">SolarCalc</b><nav>${D.nav.slice(0, 7).map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${n}</a>`).join('')}</nav></header>
        <div class="wrap"><section><div class="kicker">Étude ${D.ref} · ${D.city}</div><h1>${D.project} : <i>l'énergie<br>sans coupure</i></h1>
        <p class="lede">Un champ de 6,3 kWc et 15,4 kWh de stockage couvrent la totalité des 18,4 kWh consommés chaque jour, y compris la chaîne du froid des vaccins la nuit.</p>
        <div class="nums">${D.kpi.map((k) => `<div><b>${k.v}</b><span style="font-size:13px;color:#58645B">${k.u} · ${k.k.toLowerCase()}</span></div>`).join('')}</div>
        <div style="margin-top:22px;display:flex;justify-content:space-between"><span class="kicker" style="color:#1F3B2D">Une journée type</span><span style="font-size:12px;color:#58645B">Figure 1 — charge et production horaires</span></div>
        ${chart({ w: 860, h: 170, loadC: '#1F3B2D', pvC: '#E8742B', gap: 6, axis: '#8C8775', pvArea: true })}</section>
        <aside><div class="kicker">Proposition</div><div class="q" style="margin-top:6px">${D.quote.usd} $</div><div style="font-size:13px;color:#58645B">TTC · ≈ ${D.quote.cdf} CDF · ${D.quote.ref}</div>
        <div style="font-family:Newsreader;font-style:italic;font-size:21px;margin-top:18px;line-height:1.3">« Remboursé en ${D.payback}, puis 21 ans d'électricité payée d'avance. »</div>
        <div class="kicker" style="margin-top:24px;color:#1F3B2D">Vérifications</div>${D.checks.map((c) => `<div style="font-size:13px;padding:8px 0;border-bottom:1px solid #D8D1BF;display:flex;gap:8px"><span style="color:${c.s === 'ok' ? '#1F3B2D' : '#E8742B'};font-weight:600">${c.s === 'ok' ? '✓' : '!'}</span>${c.t}</div>`).join('')}
        <div style="margin-top:20px;background:#1F3B2D;color:#F7F4EC;padding:13px 18px;font-weight:600;font-size:14px;display:inline-block">Télécharger le PDF client</div></aside></div>`),
});

/* 07 — LUMEN : minimal contemporain, palette de commandes, split view, bordures douces */
directions.push({
    slug: 'lumen',
    html: page('Lumen', fonts('family=Onest:wght@400;500;600;700&family=Geist+Mono:wght@400;500'),
        `body{font-family:'Onest';background:#FBFBFA;color:#18181B;display:flex}
        aside{width:220px;padding:14px 10px;border-right:1px solid #EEEEEC;height:800px}
        aside a{display:flex;align-items:center;gap:10px;font-size:13.5px;padding:7px 10px;border-radius:8px;color:#52525B}aside a.on{background:#F1F1EF;color:#18181B;font-weight:500}
        .mono{font-family:'Geist Mono';font-size:11.5px;color:#71717A}
        .list{width:330px;border-right:1px solid #EEEEEC;padding:14px}
        .row{padding:10px 12px;border-radius:10px;margin-top:4px;font-size:13.5px}.row.on{background:#fff;box-shadow:0 0 0 1px #E4E4E2,0 2px 6px #0000000a}
        main{flex:1;padding:22px 30px;position:relative}
        .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:#EEEEEC;border:1px solid #EEEEEC;border-radius:12px;overflow:hidden;margin-top:18px}.kpis div{background:#fff;padding:14px}.kpis b{font-size:22px;font-weight:600}
        .palette{position:absolute;top:150px;left:60px;width:480px;background:#fff;border-radius:14px;box-shadow:0 0 0 1px #E4E4E2,0 24px 60px -12px #0000002e}
        .palette .in{padding:14px 16px;border-bottom:1px solid #EEEEEC;font-size:15px;display:flex;gap:10px;align-items:center}
        .palette .it{padding:9px 16px;font-size:13.5px;display:flex;justify-content:space-between}.palette .it.on{background:#F4F6FF;color:#2F5BFF}`,
        `<aside><div style="font-weight:700;padding:6px 10px 14px;display:flex;gap:8px;align-items:center"><span style="width:18px;height:18px;border-radius:50%;background:conic-gradient(#FFB800,#2F5BFF)"></span>SolarCalc</div>${D.nav.map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${ico([I.grid, I.user, I.home, I.bolt, I.bat, I.doc, I.coin, I.doc][i], '#71717A', 1.5, 16)}${n}</a>`).join('')}</aside>
        <div class="list"><div class="mono">PROJETS · EN ÉTUDE</div>${['Centre de santé Kasapa', 'Hôtel Lwano', 'École Mwangeji', 'Minoterie Kipushi', 'Villa Golf 12', 'Paroisse St-Jean'].map((p, i) => `<div class="row ${i === 0 ? 'on' : ''}"><div style="font-weight:500">${p}</div><div class="mono">SC-2026-0${14 + i} · ${['Devis envoyé', 'Étude', 'Facturé', 'Étude', 'Brouillon', 'Accepté'][i]}</div></div>`).join('')}</div>
        <main><div class="mono">${D.ref}</div><div style="font-size:26px;font-weight:600;letter-spacing:-.02em;margin-top:4px">${D.project}</div><div style="font-size:13px;color:#71717A">${D.client} · ${D.city}</div>
        <div class="kpis">${D.kpi.map((k) => `<div><div class="mono">${k.k}</div><b>${k.v}</b> <span style="color:#71717A;font-size:13px">${k.u}</span></div>`).join('')}</div>
        <div style="margin-top:16px;border:1px solid #EEEEEC;border-radius:12px;padding:14px;background:#fff">${chart({ w: 600, h: 150, loadC: '#D4D4D8', pvC: '#2F5BFF', gap: 4, radius: 2, axis: '#A1A1AA', font: 'Geist Mono' })}</div>
        <div style="margin-top:14px;display:flex;gap:10px">${D.checks.slice(0, 3).map(() => '').join('')}<span style="font-size:13px;background:#ECFDF3;color:#067647;padding:5px 10px;border-radius:999px">3 contrôles OK</span><span style="font-size:13px;background:#FFF6E0;color:#93590B;padding:5px 10px;border-radius:999px">1 à revoir</span><span style="font-size:13px;color:#71717A;padding:5px 0">Devis ${D.quote.usd} USD · retour ${D.payback}</span></div>
        <div class="palette"><div class="in">${ico(I.search, '#71717A')}<span>convertir</span><span class="mono" style="margin-left:auto">Échap</span></div>${['Convertir DEV-2026-0031 en facture', 'Convertir un montant USD → CDF', 'Nouveau dimensionnement rapide', 'Ouvrir le bilan énergétique'].map((t, i) => `<div class="it ${i === 0 ? 'on' : ''}"><span>${t}</span><span class="mono">${['↵', '', 'N', 'B'][i]}</span></div>`).join('')}</div></main>`),
});

/* 08 — BENTO SOLAIRE : grille bento asymétrique, rayons généreux, illustrations, ton optimiste */
directions.push({
    slug: 'bento-solaire',
    html: page('Bento Solaire', fonts('family=Syne:wght@600;700;800&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700'),
        `body{font-family:'DM Sans';background:#FFF8EA;color:#10241A;padding:20px 24px}
        header{display:flex;align-items:center;gap:10px}header .t{font-family:Syne;font-weight:800;font-size:22px}
        header nav{margin-left:30px;display:flex;gap:6px}header nav a{font-size:13px;padding:8px 14px;border-radius:999px;background:#fff}header nav a.on{background:#0F5132;color:#FFF8EA}
        .bento{display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:180px 200px 220px;gap:14px;margin-top:16px}
        .b{border-radius:26px;padding:18px;position:relative;overflow:hidden}
        .h{font-family:Syne;font-weight:800}`,
        `<header>${ico(I.sun, '#0F5132', 2.2, 28)}<span class="t">solarcalc</span><nav>${D.nav.slice(0, 6).map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${n}</a>`).join('')}</nav></header>
        <div class="bento">
        <div class="b" style="grid-column:span 3;background:#0F5132;color:#FFF8EA"><div style="font-size:13px;opacity:.8">${D.ref} · ${D.city}</div><div class="h" style="font-size:34px;line-height:1.05;margin-top:8px">${D.project}</div><div style="margin-top:12px;font-size:14px">Devis envoyé · en attente de signature</div><svg style="position:absolute;right:-30px;bottom:-40px" width="200" height="200"><circle cx="100" cy="100" r="70" fill="#FFD23F"/>${Array.from({ length: 12 }, (_, i) => `<line x1="100" y1="100" x2="${100 + 98 * Math.cos((i * Math.PI) / 6)}" y2="${100 + 98 * Math.sin((i * Math.PI) / 6)}" stroke="#FFD23F" stroke-width="6" stroke-linecap="round" stroke-dasharray="0 78 22"/>`).join('')}</svg></div>
        <div class="b" style="grid-column:span 2;background:#FFD23F"><div style="font-size:13px">Prix TTC</div><div class="h" style="font-size:44px">${D.quote.usd} $</div><div style="font-size:13px">≈ ${D.quote.cdf} FC</div></div>
        <div class="b" style="background:#fff;text-align:center"><div style="font-size:12px">Retour</div><div class="h" style="font-size:30px;margin-top:22px">4,6</div><div style="font-size:12px">ans</div></div>
        ${D.kpi.map((k, i) => `<div class="b" style="background:${['#FFFFFF', '#E6F4EA', '#FFFFFF', '#F1E8FF'][i]};${i === 0 ? 'grid-column:span 2' : ''}"><div style="font-size:13px">${k.k}</div><div class="h" style="font-size:36px;margin-top:6px">${k.v}<span style="font-size:16px"> ${k.u}</span></div><div style="font-size:12px;color:#4D6157">${k.s}</div><div style="position:absolute;right:16px;top:16px">${ico([I.home, I.sun, I.bat, I.bolt][i], '#0F5132', 2, 30)}</div></div>`).join('')}
        <div class="b" style="grid-column:span 4;background:#fff"><div class="h" style="font-size:16px">Une journée au centre</div>${chart({ w: 720, h: 170, loadC: '#0F5132', pvC: '#FFB703', gap: 6, radius: 5, axis: '#8AA096' })}</div>
        <div class="b" style="grid-column:span 2;background:#10241A;color:#FFF8EA"><div class="h" style="font-size:16px">Le devis colle à l'étude ?</div>${D.checks.map((c) => `<div style="display:flex;gap:10px;font-size:12.5px;margin-top:9px"><span style="flex:none;width:20px;height:20px;border-radius:50%;background:${c.s === 'ok' ? '#7DDB9B' : '#FFD23F'};color:#10241A;display:grid;place-items:center;font-weight:700;font-size:12px">${c.s === 'ok' ? '✓' : '!'}</span>${c.t}</div>`).join('')}</div></div>`),
});

/* 09 — CHANTIER NÉO-BRUTAL : bordures épaisses, ombres dures, jaune sécurité, étiquettes */
directions.push({
    slug: 'chantier-neo-brutal',
    html: page('Chantier', fonts('family=Archivo+Black&family=Work+Sans:wght@400;500;700&family=Space+Mono:wght@400;700'),
        `body{font-family:'Work Sans';background:#FFF8E1;color:#000;padding:18px 22px}
        .box{border:3px solid #000;box-shadow:6px 6px 0 #000;background:#fff}
        .tag{font-family:'Space Mono';font-weight:700;font-size:11px;background:#000;color:#FFCE00;padding:3px 8px;display:inline-block}
        header{display:flex;align-items:center;gap:12px;padding:10px 14px}
        header a{font-weight:700;font-size:13px;padding:6px 10px;border:2px solid transparent}header a.on{background:#FFCE00;border:2px solid #000}
        h1{font-family:'Archivo Black';font-size:44px;line-height:.95;text-transform:uppercase}
        .grid{display:grid;grid-template-columns:1.2fr 1fr;gap:22px;margin-top:20px}
        .k{display:grid;grid-template-columns:1fr 1fr;gap:16px}.k .box{padding:12px}.k b{font-family:'Archivo Black';font-size:34px}
        .btn{display:inline-block;background:#FF5A1F;color:#000;font-family:'Archivo Black';font-size:16px;padding:12px 18px;border:3px solid #000;box-shadow:4px 4px 0 #000;text-transform:uppercase}`,
        `<header class="box"><span style="font-family:Archivo Black;font-size:20px">SOLARCALC</span>${D.nav.slice(0, 7).map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${n}</a>`).join('')}<span class="tag" style="margin-left:auto">HORS LIGNE OK</span></header>
        <div class="grid"><div><span class="tag">${D.ref} — ${D.city.toUpperCase()}</span><h1 style="margin-top:10px">${D.project}</h1>
        <div class="k" style="margin-top:18px">${D.kpi.map((k, i) => `<div class="box" style="${i === 1 ? 'background:#FFCE00' : ''}"><div class="tag" style="${i === 1 ? 'background:#fff;color:#000' : ''}">${k.k.toUpperCase()}</div><div><b>${k.v}</b> <span style="font-weight:700">${k.u}</span></div><div style="font-size:12px">${k.s}</div></div>`).join('')}</div>
        <div class="box" style="margin-top:18px;padding:12px">${chart({ w: 600, h: 140, loadC: '#000', pvC: '#FFCE00', gap: 4, axis: '#000', font: 'Space Mono' })}</div></div>
        <div><div class="box" style="padding:16px;background:#000;color:#fff;box-shadow:6px 6px 0 #FF5A1F"><div class="tag">DEVIS ${D.quote.ref}</div><div style="font-family:Archivo Black;font-size:52px;color:#FFCE00;margin-top:6px">${D.quote.usd} $</div><div style="font-family:Space Mono;font-size:12px">≈ ${D.quote.cdf} CDF · RETOUR ${D.payback.toUpperCase()}</div></div>
        <div class="box" style="padding:14px;margin-top:20px"><div class="tag">CONTRÔLE QUALITÉ</div>${D.checks.map((c) => `<div style="display:flex;gap:10px;font-weight:500;font-size:13px;padding:8px 0;border-bottom:2px dashed #000"><span style="font-family:Space Mono;font-weight:700;background:${c.s === 'ok' ? '#7CFF8A' : '#FFCE00'};border:2px solid #000;padding:0 5px;height:22px">${c.s === 'ok' ? 'OK' : '!!'}</span>${c.t}</div>`).join('')}</div>
        <div style="margin-top:22px;display:flex;gap:14px"><span class="btn">Facturer</span><span class="btn" style="background:#fff">PDF client</span></div></div></div>`),
});

/* 10 — PHOTON : spectre solaire, surfaces claires étagées + en-tête nuit, filet spectral */
directions.push({
    slug: 'photon',
    html: page('Photon', fonts('family=Unbounded:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700'),
        `body{font-family:'Plus Jakarta Sans';background:#EEF1F6;color:#101828}
        .hero{background:#101828;color:#fff;padding:16px 30px 70px;position:relative}
        .hero:after{content:'';position:absolute;left:0;right:0;bottom:0;height:4px;background:linear-gradient(90deg,#FF9F1C,#FF4D6D 35%,#8B5CF6 65%,#2DD4BF)}
        nav{display:flex;gap:4px;align-items:center}nav a{font-size:13px;color:#98A2B3;padding:7px 12px;border-radius:8px}nav a.on{color:#fff;background:#ffffff14}
        .u{font-family:'Unbounded'}
        .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin:-50px 30px 0;position:relative}
        .c{background:#fff;border-radius:16px;padding:16px;box-shadow:0 1px 2px #1018280f,0 8px 24px -8px #1018281f}
        .c b{font-family:'Unbounded';font-weight:600;font-size:26px}
        .row{display:grid;grid-template-columns:1.6fr 1fr;gap:16px;margin:16px 30px}`,
        `<div class="hero"><nav><span class="u" style="font-weight:700;margin-right:24px">solar<span style="color:#FF9F1C">calc</span></span>${D.nav.slice(0, 7).map((n, i) => `<a class="${i === 2 ? 'on' : ''}">${n}</a>`).join('')}</nav>
        <div style="display:flex;justify-content:space-between;align-items:end;margin-top:26px"><div><div style="font-size:12px;color:#98A2B3;letter-spacing:.08em">${D.ref} · ${D.city.toUpperCase()}</div><div class="u" style="font-size:30px;font-weight:600;margin-top:6px">${D.project}</div></div>
        <div style="display:flex;gap:6px">${D.steps.map((s, i) => `<span style="font-size:11.5px;padding:6px 10px;border-radius:999px;background:${i < 5 ? '#ffffff14' : '#FF9F1C'};color:${i < 5 ? '#D0D5DD' : '#101828'}">${i < 5 ? '✓ ' : ''}${s}</span>`).join('')}</div></div></div>
        <div class="cards">${D.kpi.map((k, i) => `<div class="c"><div style="display:flex;justify-content:space-between;font-size:12.5px;color:#667085">${k.k}<span style="width:8px;height:8px;border-radius:50%;background:${['#FF9F1C', '#FF4D6D', '#8B5CF6', '#2DD4BF'][i]}"></span></div><b>${k.v}</b> <span style="color:#667085">${k.u}</span><div style="font-size:12px;color:#667085">${k.s}</div></div>`).join('')}</div>
        <div class="row"><div class="c"><div style="font-weight:600">Charge et production sur 24 h</div><svg width="0" height="0"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#FF9F1C"/><stop offset="1" stop-color="#FF4D6D"/></linearGradient></defs></svg>${chart({ w: 640, h: 190, loadC: '#D0D5DD', pvC: 'url(#g)', gap: 5, radius: 4, axis: '#98A2B3' })}</div>
        <div class="c"><div style="font-weight:600">Devis ${D.quote.ref}</div><div class="u" style="font-size:34px;font-weight:600;margin-top:8px">${D.quote.usd} $</div><div style="font-size:12.5px;color:#667085">≈ ${D.quote.cdf} CDF · retour ${D.payback}</div>
        ${D.checks.map((c) => `<div style="display:flex;gap:10px;font-size:12.5px;margin-top:10px"><span style="flex:none;width:18px;height:18px;border-radius:6px;background:${c.s === 'ok' ? '#DCFCE7;color:#15803D' : '#FEF3C7;color:#B45309'};display:grid;place-items:center;font-size:11px;font-weight:700">${c.s === 'ok' ? '✓' : '!'}</span>${c.t}</div>`).join('')}
        <div style="margin-top:16px;background:#101828;color:#fff;border-radius:10px;padding:11px;text-align:center;font-weight:600">Convertir en facture</div></div></div>`),
});

directions.forEach((d, i) => {
    const file = join(OUT, `dir-${String(i + 1).padStart(2, '0')}-${d.slug}.html`);
    writeFileSync(file, d.html, 'utf8');
    console.log(file);
});
