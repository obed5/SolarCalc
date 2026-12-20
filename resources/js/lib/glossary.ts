/**
 * Glossaire des termes techniques affichés dans l'application : une courte définition pour chaque
 * abréviation, utilisée en aide sous les champs (hint) et en info-bulle sur les valeurs (<Term>).
 */

export interface GlossaryEntry {
    /** Libellé court affiché dans les listes, ex. « TT — masses à une terre locale ». */
    option: string;
    /** Définition complète, en une ou deux phrases. */
    description: string;
}

/** Régimes de neutre (schémas de liaison à la terre, CEI 60364). */
export const EARTHING_SYSTEMS: Record<string, GlossaryEntry> = {
    TT: {
        option: 'TT — neutre à la terre, masses sur une terre locale',
        description:
            'Le neutre du transformateur est relié à la terre et les masses de l’installation à une prise de terre locale séparée. La protection des personnes repose sur les différentiels (DDR 30 mA). C’est le schéma courant des bâtiments raccordés au réseau public basse tension.',
    },
    'TN-S': {
        option: 'TN-S — neutre (N) et protection (PE) séparés',
        description:
            'Le neutre est relié à la terre au transformateur et les masses à ce même point par un conducteur de protection (PE) distinct du neutre (N) sur toute l’installation. Un défaut d’isolement devient un court-circuit, coupé par le disjoncteur ou le fusible.',
    },
    'TN-C-S': {
        option: 'TN-C-S — N et PE confondus (PEN) puis séparés',
        description:
            'Le neutre et la protection circulent sur un même conducteur (PEN) en amont, puis sont séparés en N + PE dans l’installation. Une fois séparés, ils ne doivent plus jamais être reliés, et le PEN ne doit jamais être coupé.',
    },
    IT: {
        option: 'IT — neutre isolé, continuité de service',
        description:
            'Le neutre est isolé de la terre (ou relié par une forte impédance) et les masses sont à la terre. Un premier défaut ne coupe pas l’alimentation (hôpitaux, industrie), mais un contrôleur permanent d’isolement doit le signaler pour qu’il soit éliminé avant un second défaut.',
    },
};

/** Définitions des grandeurs et abréviations techniques, par clé de champ. */
export const TERMS: Record<string, string> = {
    // Bilan énergétique
    power_factor:
        'cos φ (facteur de puissance) : part de la puissance réellement utile. 1 pour un appareil résistif (fer, bouilloire), 0,8 à 0,9 pour un moteur ou un compresseur.',
    startup_factor:
        'k démarrage : multiple de la puissance nominale appelé au démarrage. 1 pour une ampoule, 3 à 6 pour un moteur, une pompe ou un compresseur de frigo. L’onduleur doit encaisser cette pointe.',
    utilization_factor:
        'ku (facteur d’utilisation) : part de la puissance réellement consommée pendant la durée d’usage. Un réfrigérateur annoncé 150 W qui tourne par cycles a un ku d’environ 0,35.',
    simultaneity_factor:
        'ks (coefficient de simultanéité) : part des appareils identiques qui fonctionnent en même temps. 1 si tous tournent ensemble, 0,5 si la moitié seulement.',
    load_type: 'AC : courant alternatif (prises 230 V). DC : courant continu (appareils 12/24/48 V branchés directement sur les batteries).',
    priority:
        'Critique : doit rester alimenté en toutes circonstances. Normale : usage courant. Délestable : peut être coupé ou décalé quand l’énergie manque.',
    nominal_current_a: 'In (courant nominal) : intensité absorbée en fonctionnement normal, lue sur la plaque signalétique.',

    // Site et production
    hsp: 'HSP (heures de soleil pic) : énergie solaire reçue par jour exprimée en heures à 1 000 W/m². Ex. 4,5 h ≈ 4,5 kWh/m²/jour.',
    phase_type: 'Monophasé : une phase + neutre (230 V), habitations et petits commerces. Triphasé : trois phases (400 V entre phases), gros moteurs et bâtiments importants.',
    frequency_hz: 'Fréquence du réseau : 50 Hz en RD Congo et dans la majeure partie de l’Afrique.',
    roof_azimuth_deg: 'Azimut : orientation du pan de toiture par rapport au sud (convention PVGIS) : 0° = sud, −90° = est, +90° = ouest, 180° = nord. Au sud de l’équateur (Lubumbashi, Kinshasa), un pan orienté nord (180°) produit le plus.',
    system_type: 'Hybride : solaire + batteries + réseau ou groupe. Autonome (off-grid) : sans réseau. Réseau (on-grid) : sans batterie, injecte ou autoconsomme. Secours (backup) : batteries qui prennent le relais lors des coupures.',
    site_temp_min: 'Température la plus basse du site : par temps froid la tension des panneaux monte ; elle fixe le nombre maximal de panneaux en série sans dépasser la tension de l’onduleur.',
    site_temp_max: 'Température la plus haute du site : par forte chaleur la tension et la production des panneaux baissent ; elle fixe le nombre minimal de panneaux en série.',
    generator_kwh_per_liter: 'Rendement du groupe : énergie produite par litre de gazole, souvent 2,5 à 3,5 kWh/L selon la taille du groupe et sa charge.',
    roof_tilt_deg: 'Inclinaison : angle du pan par rapport à l’horizontale. Proche de la latitude du site pour une production annuelle maximale, 10° minimum pour l’auto-nettoyage.',
    shading_loss_pct: 'Pertes d’ombrage : énergie perdue à cause des ombres (arbres, bâtiments, acrotères) sur la journée et l’année.',
    coverage_target_pct: 'Taux de couverture : part de la consommation que le système solaire doit fournir.',

    // Stockage
    dod_pct: 'DoD (profondeur de décharge) : part de la capacité qu’on s’autorise à utiliser. 80 à 90 % pour le lithium (LFP), 50 % pour le plomb, pour préserver la durée de vie.',
    autonomy_days: 'Autonomie : nombre de jours où les batteries alimentent seules les charges, sans soleil.',
    bus_voltage_v: 'Tension du parc batterie (bus DC) : 12, 24 ou 48 V. Plus la puissance est élevée, plus la tension doit l’être pour limiter le courant et la section des câbles.',
    chemistry: 'Chimie : LFP (lithium fer phosphate, longue durée de vie), NMC (lithium), AGM / GEL (plomb).',

    // Panneaux et onduleurs
    voc_v: 'Voc (tension à circuit ouvert) : tension du panneau sans charge. Elle augmente par temps froid et fixe le nombre maximal de panneaux en série.',
    vmpp_v: 'Vmpp : tension au point de puissance maximale, en fonctionnement normal.',
    isc_a: 'Isc (courant de court-circuit) : courant maximal du panneau, utilisé pour dimensionner fusibles et câbles.',
    impp_a: 'Impp : courant au point de puissance maximale.',
    noct_c: 'NOCT : température de fonctionnement des cellules en conditions réelles (800 W/m², 20 °C ambiant).',
    mppt: 'MPPT (suivi du point de puissance maximale) : électronique qui ajuste en permanence la tension des panneaux pour en tirer le maximum de puissance.',
    controller_type: 'MPPT : extrait le maximum des panneaux (15 à 30 % de plus), accepte une tension panneaux plus élevée que la batterie. PWM : plus simple et moins cher, la tension panneaux doit être proche de celle de la batterie.',
    iz: 'Iz : courant que le câble peut porter en permanence, corrigé selon la température (kT) et le regroupement des câbles (kg).',
    mppt_trackers: 'Trackers MPPT : nombre d’entrées indépendantes de l’onduleur ; chacune reçoit ses propres chaînes de panneaux.',
    surge_power_w: 'Puissance crête : puissance que l’onduleur supporte quelques secondes, pour le démarrage des moteurs et compresseurs.',
    inverter_type: 'Hybride : panneaux + batteries + réseau. Autonome (off-grid) : sans réseau. Réseau (on-grid) : injecte sur le réseau, sans batterie.',

    // Protections et câbles
    curve: 'Courbe de déclenchement : B (charges résistives, éclairage), C (usage général), D (moteurs, forts appels de courant), gPV (fusibles photovoltaïques).',
    breaking_capacity_ka: 'Pouvoir de coupure : courant de court-circuit maximal que l’appareil sait couper sans être détruit (en kA).',
    residual_current_ma: 'Sensibilité différentielle : courant de fuite qui déclenche le différentiel. 30 mA protège les personnes.',
    spd_type: 'Type de parafoudre : T1 (coup de foudre direct, bâtiment avec paratonnerre), T2 (surtensions induites, cas courant), T1+T2 (les deux).',
    rcd: 'DDR (dispositif différentiel résiduel) : coupe le circuit dès qu’un courant de fuite vers la terre dépasse son seuil (30 mA pour la protection des personnes).',
    voltage_drop: 'Chute de tension : perte de tension le long du câble. Limitée à 3 % (éclairage) ou 5 % (autres usages) en basse tension, 1 à 3 % côté continu.',
};

/** Définition d'un régime de neutre, ou chaîne vide si inconnu. */
export function earthingDescription(code: string | null | undefined): string {
    return code ? EARTHING_SYSTEMS[code]?.description ?? '' : '';
}

/**
 * Définition propre à chaque valeur d'une liste : l'aide sous le champ suit l'option choisie.
 * Clé = nom du champ, puis valeur de l'option.
 */
export const OPTION_TERMS: Record<string, Record<string, string>> = {
    system_type: {
        hybrid: 'Hybride : panneaux + batteries + réseau ou groupe. Le solaire alimente en priorité, les batteries prennent le relais, le réseau ou le groupe complète.',
        off_grid: 'Autonome (off-grid) : aucun réseau. Panneaux et batteries doivent couvrir seuls toute la consommation, y compris les jours sans soleil.',
        on_grid: 'Réseau (on-grid) : sans batterie. Les panneaux réduisent la facture tant que le réseau est présent ; l’installation s’arrête pendant les coupures.',
        backup: 'Secours (backup) : des batteries rechargées par le réseau prennent le relais pendant les coupures, avec ou sans panneaux.',
    },
    phase_type: {
        single_phase: 'Monophasé : une phase + neutre, 230 V. Habitations, bureaux et petits commerces, jusqu’à environ 10 kW.',
        three_phase: 'Triphasé : trois phases (400 V entre phases, 230 V phase-neutre). Gros moteurs, pompes, ateliers, hôpitaux et bâtiments importants.',
    },
    load_type: {
        AC: 'AC (courant alternatif) : appareil branché sur une prise 230 V, alimenté par l’onduleur.',
        DC: 'DC (courant continu) : appareil 12/24/48 V branché directement sur les batteries, sans passer par l’onduleur.',
    },
    priority: {
        critical: 'Critique : doit rester alimenté en toutes circonstances (froid médical, sécurité, réseau informatique).',
        normal: 'Normale : usage courant, alimenté tant que l’énergie le permet.',
        deferrable: 'Délestable : peut être coupé ou décalé aux heures de soleil quand l’énergie manque (climatisation, chauffe-eau, repassage).',
    },
    controller_type: {
        MPPT: 'MPPT : extrait le maximum des panneaux (15 à 30 % de plus qu’un PWM) et accepte une tension panneaux bien plus élevée que celle des batteries.',
        PWM: 'PWM : plus simple et moins cher ; la tension des panneaux doit rester proche de celle des batteries (panneaux 12 V sur batterie 12 V).',
    },
    bus_voltage_v: {
        '12': '12 V : petites installations, jusqu’à environ 1 kW (éclairage, TV, petit frigo). Au-delà, les courants et les câbles deviennent trop gros.',
        '24': '24 V : installations moyennes, environ 1 à 3 kW.',
        '48': '48 V : installations au-delà d’environ 3 kW ; courants deux fois plus faibles qu’en 24 V, câbles plus fins.',
    },
    frequency_hz: {
        '50': '50 Hz : fréquence du réseau en RD Congo, en Afrique (hors quelques pays) et en Europe.',
        '60': '60 Hz : Amériques et quelques autres pays. Vérifier la compatibilité des appareils.',
    },
};

/** Aide d'un champ liste : définition de l'option choisie, sinon définition générale du champ. */
export function describeOption(field: string, value: string | number | null | undefined): string {
    const byValue = value != null ? OPTION_TERMS[field]?.[String(value)] : undefined;
    return byValue ?? TERMS[field] ?? '';
}

/** Description d'un profil normatif construite depuis ses données (normes, limites de calcul). */
export function normProfileDescription(
    profile:
        | {
              standard_reference?: string | null;
              applicability_scope?: string | null;
              max_vdrop_dc_pct?: number | null;
              max_vdrop_ac_lighting_pct?: number | null;
              max_vdrop_ac_other_pct?: number | null;
          }
        | null
        | undefined,
): string {
    const intro = 'Le profil normatif fixe les normes et les limites appliquées par tous les calculs du projet.';
    if (!profile) return intro;
    const parts = [intro];
    if (profile.standard_reference) parts.push(`Normes : ${profile.standard_reference}.`);
    const fmt = (v: number) => String(v).replace('.', ',');
    const limits: string[] = [];
    if (profile.max_vdrop_dc_pct != null) limits.push(`${fmt(profile.max_vdrop_dc_pct)} % côté continu`);
    if (profile.max_vdrop_ac_lighting_pct != null) limits.push(`${fmt(profile.max_vdrop_ac_lighting_pct)} % éclairage`);
    if (profile.max_vdrop_ac_other_pct != null) limits.push(`${fmt(profile.max_vdrop_ac_other_pct)} % autres usages`);
    if (limits.length) parts.push(`Chute de tension maximale : ${limits.join(', ')}.`);
    if (profile.applicability_scope) parts.push(profile.applicability_scope);
    return parts.join(' ');
}
