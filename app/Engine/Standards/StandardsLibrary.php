<?php

declare(strict_types=1);

namespace App\Engine\Standards;

/**
 * Livre des normes : références citées par les calculs, et norme(s) de chaque dimensionnement.
 *
 * Les textes officiels sont protégés par le droit d'auteur : seuls la référence, l'édition, un résumé
 * rédigé pour SolarCalc et le lien vers l'éditeur figurent ici. Les éditions ont été contrôlées sur les
 * pages citées dans « url » à la date CHECKED_ON.
 */
final class StandardsLibrary
{
    public const CHECKED_ON = '2026-12-27';

    /** Règle de la norme utilisée dans le calcul. */
    public const APPLIED = 'applied';

    /** La norme sert de cadre ; la formule vient en partie d'une convention de métier. */
    public const METHOD = 'method';

    /** Exigence de la norme que SolarCalc ne contrôle pas. */
    public const VERIFY = 'verify';

    public const ROLE_LABELS = [
        self::APPLIED => 'Règle appliquée',
        self::METHOD => 'Cadre de la méthode',
        self::VERIFY => 'À vérifier par vous',
    ];

    public const DOMAINS = [
        'electrical' => 'Électricité basse tension',
        'solar' => 'Solaire',
        'storage' => 'Batteries',
        'protection' => 'Foudre et surtensions',
        'lighting' => 'Éclairage',
        'low_voltage' => 'Courants faibles',
    ];

    /** Calculs qui ne dimensionnent aucun équipement. */
    public const NON_NORMATIVE = [
        'financial_analysis' => 'Calcul économique : il ne dimensionne aucun équipement et aucune norme technique ne le fixe.',
    ];

    /** @var array<string, array{code: string, edition: string, title: string, domain: string, publisher: string, summary: string, points: array<int, string>, url: string, aliases?: array<int, string>}> */
    private const STANDARDS = [
        'iec-60364-1' => [
            'code' => 'IEC 60364-1', 'edition' => '2025 (éd. 6.0)', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Installations électriques à basse tension : principes fondamentaux et caractéristiques générales',
            'summary' => 'Point de départ de la série IEC 60364 : évaluer les besoins, l\'alimentation et la structure de l\'installation avant de choisir le matériel.',
            'points' => [
                'La puissance appelée tient compte de la simultanéité des appareils : tous ne fonctionnent pas en même temps.',
                'Les coefficients de simultanéité de l\'application sont vos hypothèses de projet ; ils ne sont pas imposés par la norme.',
            ],
            'url' => 'https://store.standards.org.au/product/iec-60364-1-2025', 'aliases' => ['IEC 60364'],
        ],
        'iec-60364-4-41' => [
            'code' => 'IEC 60364-4-41', 'edition' => '2005 + A1:2017', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Protection contre les chocs électriques',
            'summary' => 'Règles pour protéger les personnes : mise à la terre, coupure automatique et différentiels.',
            'points' => [
                'En schéma TT, l\'application vérifie que la résistance de terre multipliée par le courant du différentiel reste sous la tension limite (50 V).',
                'Les prises d\'usage courant sont protégées par un différentiel de 30 mA au plus.',
                'La résistance de terre doit être mesurée sur place : une valeur calculée ne suffit pas.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/60169',
        ],
        'iec-60364-4-43' => [
            'code' => 'IEC 60364-4-43', 'edition' => '2023 (éd. 4.0)', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Protection contre les surintensités',
            'summary' => 'Relie le courant du circuit, le calibre de la protection et ce que le câble peut supporter.',
            'points' => [
                'Règle utilisée par l\'application : Ib ≤ In ≤ Iz (courant du circuit ≤ calibre ≤ courant admissible du câble).',
                'Le pouvoir de coupure du disjoncteur doit couvrir le court-circuit possible à son emplacement.',
            ],
            'url' => 'https://webstore.ansi.org/standards/iec/iec6036443ed2023',
        ],
        'iec-60364-5-52' => [
            'code' => 'IEC 60364-5-52', 'edition' => '2009 + A1:2024 (éd. 3.1)', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Choix et pose des canalisations',
            'summary' => 'Base du choix des câbles : mode de pose, courant admissible, température, groupement et chute de tension.',
            'points' => [
                'L\'application part de 30 °C dans l\'air et 20 °C dans le sol, puis corrige selon la température et le nombre de circuits groupés.',
                'L\'annexe G, informative, donne comme repères 3 % de chute de tension en éclairage et 5 % ailleurs sur réseau public (6 % et 8 % sur alimentation privée).',
                'L\'application garde les limites de votre profil normatif, 3 % et 5 % au départ, même sur une installation solaire autonome : c\'est le choix prudent.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/103734',
        ],
        'iec-60364-5-54' => [
            'code' => 'IEC 60364-5-54', 'edition' => '2011 + A1:2021', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Mises à la terre et conducteurs de protection',
            'summary' => 'Prises de terre, conducteurs de protection et liaisons équipotentielles.',
            'points' => [
                'La formule des piquets de l\'application donne un ordre de grandeur, pas une valeur de réception.',
                'Mesurez la terre au telluromètre après la pose.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/68865',
        ],
        'iec-60364-7-712' => [
            'code' => 'IEC 60364-7-712', 'edition' => '2025 (éd. 3)', 'domain' => 'solar', 'publisher' => 'IEC',
            'title' => 'Installations d\'alimentation solaire photovoltaïque',
            'summary' => 'Exigences propres au solaire dans une installation basse tension. L\'édition 2025 a été largement remaniée et traite aussi du stockage.',
            'points' => ['Coupures, protections et liaisons du champ solaire : à contrôler sur le schéma et sur place.'],
            'url' => 'https://webstore.ansi.org/standards/iec/iec60364712ed2025',
        ],
        'iec-60909-0' => [
            'code' => 'IEC 60909-0', 'edition' => '2016 (éd. 2)', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Courants de court-circuit dans les réseaux triphasés : calcul des courants',
            'summary' => 'Méthode complète de calcul des courants de court-circuit.',
            'points' => ['L\'application utilise une méthode simplifiée des impédances. Pour un gros site, une étude complète reste nécessaire.'],
            'url' => 'https://webstore.iec.ch/en/publication/24100', 'aliases' => ['IEC 60909'],
        ],
        'iec-61439-3' => [
            'code' => 'IEC 61439-3', 'edition' => '2024', 'domain' => 'electrical', 'publisher' => 'IEC',
            'title' => 'Tableaux de répartition utilisables par des personnes ordinaires',
            'summary' => 'Concerne les tableaux des logements et locaux courants. Elle complète la partie générale IEC 61439-1:2020.',
            'points' => ['Choisissez un coffret déclaré conforme par son fabricant ; l\'application calcule sa taille et son calibre, pas sa conformité.'],
            'url' => 'https://webstore.iec.ch/en/publication/68496', 'aliases' => ['IEC 61439'],
        ],
        'nf-c-15-100' => [
            'code' => 'NF C 15-100', 'edition' => 'série d\'août 2024', 'domain' => 'electrical', 'publisher' => 'AFNOR',
            'title' => 'Installations électriques à basse tension (France)',
            'summary' => 'Norme française, réorganisée en 2024 en plusieurs parties : la partie 1 pour les règles générales, la partie 10 pour le logement.',
            'points' => [
                'L\'application s\'en sert comme repère pour le nombre de prises, de points et de circuits par pièce.',
                'Les repères de l\'application sont des usages courants : contrôlez-les dans l\'édition en vigueur.',
                'Hors de France, elle est indicative, sauf si votre client ou un contrat la demande.',
            ],
            'url' => 'https://www.boutique.afnor.org/fr-fr/norme/nf-c151001/fa186953/423384',
        ],
        'iec-62548-1' => [
            'code' => 'IEC 62548-1', 'edition' => '2023 + A1:2025 (éd. 1.1)', 'domain' => 'solar', 'publisher' => 'IEC',
            'title' => 'Champs photovoltaïques : exigences de conception',
            'summary' => 'Conception du champ de panneaux : câblage continu, protections, coupure et mise à la terre. Remplace IEC 62548:2016.',
            'points' => [
                'La tension des panneaux monte quand il fait froid : l\'application la calcule à la température la plus basse du site.',
                'Le courant de court-circuit est majoré, de 1,25 au départ, pour choisir câbles et protections.',
                'À partir de 3 chaînes en parallèle, l\'application demande un fusible par chaîne.',
                'La norme ne couvre pas les batteries ni les appareils alimentés.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/110893', 'aliases' => ['IEC 62548'],
        ],
        'iec-61724-1' => [
            'code' => 'IEC 61724-1', 'edition' => '2021 (éd. 2)', 'domain' => 'solar', 'publisher' => 'IEC',
            'title' => 'Performance des systèmes photovoltaïques : surveillance',
            'summary' => 'Vocabulaire et méthodes pour suivre et analyser la production d\'une installation solaire.',
            'points' => [
                'L\'application en reprend la notion de ratio de performance (PR), qui regroupe les pertes entre le soleil reçu et l\'énergie utile.',
                'La formule de puissance crête est une méthode de métier ; la norme ne fixe pas la taille du champ.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/65561', 'aliases' => ['IEC 61724'],
        ],
        'iec-ts-62257' => [
            'code' => 'IEC TS 62257-100', 'edition' => '2022', 'domain' => 'solar', 'publisher' => 'IEC',
            'title' => 'Énergies renouvelables et systèmes hybrides pour l\'électrification rurale : vue d\'ensemble',
            'summary' => 'Présente la série IEC 62257, des spécifications techniques pour les sites isolés dans les pays en développement.',
            'points' => ['Elle sert de cadre aux sites sans réseau : partir des besoins, puis choisir la source, le stockage et la distribution.'],
            'url' => 'https://www.vde-verlag.de/iec-normen/preview-pdf/info_iects62257-100{ed1.0}en.pdf', 'aliases' => ['IEC TS 62257'],
        ],
        'iec-62509' => [
            'code' => 'IEC 62509', 'edition' => '2010', 'domain' => 'solar', 'publisher' => 'IEC',
            'title' => 'Contrôleurs de charge de batteries pour systèmes photovoltaïques',
            'summary' => 'Performance et fonctionnement des régulateurs solaires. Elle est écrite pour les batteries au plomb.',
            'points' => ['Pour une batterie au lithium, suivez les réglages du fabricant de la batterie et du régulateur.'],
            'url' => 'https://webstore.iec.ch/en/publication/7142',
        ],
        'ute-c-15-712-1' => [
            'code' => 'UTE C 15-712-1', 'edition' => 'juillet 2013', 'domain' => 'solar', 'publisher' => 'AFNOR / UTE',
            'title' => 'Installations photovoltaïques raccordées au réseau, sans stockage (France)',
            'summary' => 'Guide pratique français, utilisé avec la NF C 15-100.',
            'points' => ['Le profil France de l\'application limite la chute de tension en courant continu à 1 %.'],
            'url' => 'https://www.boutique.afnor.org/fr-fr/norme/ute-c157121/fa183762/1383',
        ],
        'ute-c-15-712-2' => [
            'code' => 'UTE C 15-712-2', 'edition' => 'juillet 2013', 'domain' => 'solar', 'publisher' => 'AFNOR / UTE',
            'title' => 'Installations photovoltaïques autonomes avec batteries (France)',
            'summary' => 'Guide pratique français pour les sites non raccordés au réseau public.',
            'points' => ['À consulter pour les sites isolés étudiés avec le profil France.'],
            'url' => 'https://www.boutique.afnor.org/fr-fr/norme/ute-c157122/fa183763/41938',
        ],
        'iec-61427-1' => [
            'code' => 'IEC 61427-1', 'edition' => '2013', 'domain' => 'storage', 'publisher' => 'IEC',
            'title' => 'Batteries pour le stockage d\'énergies renouvelables : applications solaires hors réseau',
            'summary' => 'Exigences générales et essais pour tous les types de batteries utilisées dans le solaire hors réseau.',
            'points' => [
                'Elle sert à juger la batterie choisie, par exemple sa tenue aux cycles.',
                'La formule de capacité (autonomie, décharge, rendements) est une méthode de métier : la norme ne fixe pas la taille du parc.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/5449', 'aliases' => ['IEC 61427'],
        ],
        'iec-62619' => [
            'code' => 'IEC 62619', 'edition' => '2022 (éd. 2)', 'domain' => 'storage', 'publisher' => 'IEC',
            'title' => 'Sécurité des batteries au lithium pour applications industrielles',
            'summary' => 'Exigences de sécurité des batteries lithium fixes et industrielles, véhicules routiers exclus.',
            'points' => ['Demandez au fournisseur le certificat de la batterie proposée ; l\'application ne peut pas le contrôler.'],
            'url' => 'https://webstore.ansi.org/preview-pages/iec/preview_iec62619%7Bed2.0.cmv%7Den.pdf',
        ],
        'iec-62485-2' => [
            'code' => 'IEC 62485-2', 'edition' => '2010', 'domain' => 'storage', 'publisher' => 'IEC',
            'title' => 'Sécurité des installations de batteries : batteries fixes',
            'summary' => 'Pose, usage et entretien des batteries fixes au plomb et au nickel. Elle ne vise pas le lithium.',
            'points' => ['Prévoyez l\'aération du local des batteries au plomb : l\'application ne la calcule pas.'],
            'url' => 'https://webstore.iec.ch/en/publication/7091',
        ],
        'iec-62305-2' => [
            'code' => 'IEC 62305-2', 'edition' => '2024 (éd. 3)', 'domain' => 'protection', 'publisher' => 'IEC',
            'title' => 'Protection contre la foudre : évaluation des risques',
            'summary' => 'Méthode pour estimer le risque de foudre d\'un bâtiment et choisir les protections.',
            'points' => [
                'L\'application donne une indication à partir de la densité de foudroiement (Ng). L\'édition 2024 utilise la densité de points d\'impact (NSG).',
                'Une vraie analyse de risque reste nécessaire pour les bâtiments exposés ou sensibles.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/28137',
        ],
        'iec-61643-32' => [
            'code' => 'IEC 61643-32', 'edition' => '2017', 'domain' => 'protection', 'publisher' => 'IEC',
            'title' => 'Parafoudres des installations photovoltaïques : choix et application',
            'summary' => 'Choix, pose et coordination des parafoudres côté panneaux (jusqu\'à 1 500 V continu) et côté alternatif.',
            'points' => [
                'Le parafoudre doit supporter la tension maximale des panneaux par temps froid.',
                'Des exigences supplémentaires peuvent s\'appliquer aux installations avec batteries.',
            ],
            'url' => 'https://webstore.iec.ch/en/publication/30774',
        ],
        'en-12464-1' => [
            'code' => 'EN 12464-1', 'edition' => '2021', 'domain' => 'lighting', 'publisher' => 'CEN',
            'title' => 'Éclairage des lieux de travail intérieurs',
            'summary' => 'Exigences européennes d\'éclairage selon la tâche. Elle ne traite pas de l\'éclairage de secours.',
            'points' => [
                'Le niveau en lux que vous saisissez doit correspondre à l\'usage du local.',
                'La méthode du flux estime le nombre de luminaires ; elle ne vérifie ni l\'éblouissement ni l\'uniformité.',
            ],
            'url' => 'https://knowledge.bsigroup.com/products/light-and-lighting-lighting-of-work-places-indoor-work-places-2/standard',
        ],
        'iso-cie-8995-1' => [
            'code' => 'ISO/CIE 8995-1', 'edition' => '2025', 'domain' => 'lighting', 'publisher' => 'ISO / CIE',
            'title' => 'Éclairage des lieux de travail : intérieur',
            'summary' => 'Référence internationale équivalente par son sujet à l\'EN 12464-1.',
            'points' => ['À privilégier hors d\'Europe pour choisir le niveau d\'éclairage.'],
            'url' => 'https://www.iso.org/standard/76342.html',
        ],
        'iec-62676-4' => [
            'code' => 'IEC 62676-4', 'edition' => '2025', 'domain' => 'low_voltage', 'publisher' => 'IEC',
            'title' => 'Vidéosurveillance : guide d\'application',
            'summary' => 'Étude, pose, essais, mise en service et entretien des systèmes de vidéosurveillance. Remplace l\'édition 2014.',
            'points' => [
                'Écrivez d\'abord ce que chaque caméra doit permettre de voir, puis choisissez le modèle et l\'emplacement.',
                'Le calcul d\'espace disque de l\'application est arithmétique : débit × durée. Il n\'est pas fixé par la norme.',
            ],
            'url' => 'https://www.boutique.afnor.org/en-gb/standard/iec-6267642025/video-surveillance-systems-for-use-in-security-applications-part-4-applicat/xs305185/451360',
        ],
        'ieee-802-3' => [
            'code' => 'IEEE 802.3', 'edition' => 'PoE : 802.3af, at et bt', 'domain' => 'low_voltage', 'publisher' => 'IEEE',
            'title' => 'Ethernet et alimentation des appareils par le câble réseau (PoE)',
            'summary' => 'Définit la puissance qu\'un switch peut envoyer à une caméra ou à un appareil par le câble réseau.',
            'points' => ['Une partie de la puissance se perd dans le câble : l\'application en tient compte pour le nombre de caméras par switch.'],
            'url' => 'https://cisco.com/c/en/us/solutions/collateral/enterprise-networks/nb-06-upoe-plus-it-ot-wp-cte-en.html',
        ],
        'iso-iec-11801-1' => [
            'code' => 'ISO/IEC 11801-1', 'edition' => '2017 + A1:2025', 'domain' => 'low_voltage', 'publisher' => 'ISO / IEC',
            'title' => 'Câblage générique des bâtiments : exigences générales',
            'summary' => 'Règles communes du câblage réseau en cuivre et en fibre.',
            'points' => ['L\'application limite une liaison cuivre à 90 m de câble fixe, soit 100 m avec les cordons.'],
            'url' => 'https://www.vde-verlag.de/iec-normen/preview-pdf/info_isoiec11801-1{ed1.1}en.pdf',
        ],
        'iec-60839-11-2' => [
            'code' => 'IEC 60839-11-2', 'edition' => '2014', 'domain' => 'low_voltage', 'publisher' => 'IEC',
            'title' => 'Contrôle d\'accès électronique : guide d\'application',
            'summary' => 'Étude, pose, mise en service, entretien et documentation du contrôle d\'accès.',
            'points' => ['Les portes d\'évacuation doivent rester ouvrables de l\'intérieur, même sans courant.'],
            'url' => 'https://webstore.iec.ch/en/publication/3663',
        ],
        'en-50131-1' => [
            'code' => 'EN 50131-1', 'edition' => '2006, modifiée jusqu\'à A3:2020', 'domain' => 'low_voltage', 'publisher' => 'CENELEC',
            'title' => 'Systèmes d\'alarme contre l\'intrusion : exigences système',
            'summary' => 'Classe les alarmes en 4 grades de sécurité et 4 classes d\'environnement.',
            'points' => ['Choisissez le grade selon le risque du site ; il guide le matériel et l\'autonomie de secours.'],
            'url' => 'https://security.gallagher.com/en/Blog/intruder-alarm-grades-explained',
        ],
        'clc-ts-50131-7' => [
            'code' => 'CLC/TS 50131-7', 'edition' => '2010', 'domain' => 'low_voltage', 'publisher' => 'CENELEC',
            'title' => 'Systèmes d\'alarme contre l\'intrusion : guide d\'application',
            'summary' => 'Étude, pose, mise en service et entretien des alarmes.',
            'points' => ['L\'emplacement des détecteurs se décide sur place : l\'application ne le vérifie pas.'],
            'url' => 'https://standards.iteh.ai/catalog/standards/clc/24f3e03c-4a08-4b09-b72b-351bcbe251ca/clc-ts-50131-7-2010',
        ],
        'iec-62820-3-1' => [
            'code' => 'IEC 62820-3-1', 'edition' => 'éd. 1.0', 'domain' => 'low_voltage', 'publisher' => 'IEC',
            'title' => 'Interphones de bâtiment : guide d\'application général',
            'summary' => 'Étude, pose, mise en service et entretien des interphones utilisés pour la sécurité.',
            'points' => ['Les exigences techniques des appareils sont dans IEC 62820-1-1 et 1-2.'],
            'url' => 'https://www.vde-verlag.de/iec-normen/preview-pdf/info_iec62820-3-1{ed1.0}b.pdf',
        ],
        'cen-ts-54-14' => [
            'code' => 'CEN/TS 54-14', 'edition' => '2018', 'domain' => 'low_voltage', 'publisher' => 'CEN',
            'title' => 'Détection et alarme incendie : étude, pose et entretien',
            'summary' => 'Lignes directrices européennes pour concevoir et entretenir une détection incendie.',
            'points' => [
                'Le nombre et l\'emplacement des détecteurs doivent être validés par un professionnel qualifié.',
                'La réglementation locale peut exiger davantage.',
            ],
            'url' => 'https://standards.iteh.ai/catalog/standards/cen/1e5f3f13-af3a-42be-8f2d-ff9b8fea5601/cen-ts-54-14-2018', 'aliases' => ['EN 54-14'],
        ],
        'en-54-4' => [
            'code' => 'EN 54-4', 'edition' => '1997, modifiée A2:2006', 'domain' => 'low_voltage', 'publisher' => 'CEN',
            'title' => 'Détection et alarme incendie : équipement d\'alimentation électrique',
            'summary' => 'Exigences et essais de l\'alimentation et du secours d\'une centrale incendie.',
            'points' => ['Choisissez une alimentation certifiée. Le calcul de batterie de l\'application ne remplace pas ce certificat.'],
            'url' => 'https://standards.iteh.ai/catalog/standards/cen/3ec95c05-92ca-4ebd-a6ba-ca9cb8ffc3a8/en-54-4-1997-a2-2006',
        ],
    ];

    /** @var array<string, array{label: string, refs: array<int, array{0: string, 1: string, 2: string}>}> calcul => [norme, rôle, usage] */
    private const MODULES = [
        'energy_balance' => ['label' => 'Bilan énergétique', 'refs' => [
            ['iec-60364-1', self::METHOD, 'Puissance appelée et simultanéité des appareils'],
            ['iec-ts-62257', self::METHOD, 'Évaluation des besoins d\'un site isolé'],
        ]],
        'pv_sizing' => ['label' => 'Panneaux solaires', 'refs' => [
            ['iec-61724-1', self::METHOD, 'Ratio de performance (PR) du champ'],
            ['iec-62548-1', self::VERIFY, 'Conception, câblage et protections du champ'],
        ]],
        'battery_sizing' => ['label' => 'Batteries', 'refs' => [
            ['iec-61427-1', self::METHOD, 'Batteries pour le solaire hors réseau'],
            ['iec-62619', self::VERIFY, 'Sécurité des batteries au lithium'],
            ['iec-62485-2', self::VERIFY, 'Local et pose des batteries au plomb'],
        ]],
        'charge_controller' => ['label' => 'Régulateur solaire', 'refs' => [
            ['iec-62548-1', self::APPLIED, 'Tension par temps froid, courant majoré et fusibles'],
            ['iec-62509', self::VERIFY, 'Performance et protections du régulateur'],
        ]],
        'compatibility' => ['label' => 'Panneaux, onduleur et batterie', 'refs' => [
            ['iec-62548-1', self::APPLIED, 'Tension par temps froid, courant majoré et fusibles'],
            ['iec-60364-7-712', self::VERIFY, 'Raccordement du solaire à l\'installation'],
        ]],
        'hourly_simulation' => ['label' => 'Simulation horaire', 'refs' => [
            ['iec-61724-1', self::METHOD, 'Grandeurs de production et de performance'],
        ]],
        'electrical_calc' => ['label' => 'Câbles et protections', 'refs' => [
            ['iec-60364-5-52', self::APPLIED, 'Section des câbles et chute de tension'],
            ['iec-60364-4-43', self::APPLIED, 'Calibre des protections (Ib ≤ In ≤ Iz)'],
            ['iec-60364-4-41', self::APPLIED, 'Différentiel et résistance de terre'],
            ['iec-60909-0', self::METHOD, 'Court-circuit, par une méthode simplifiée'],
        ]],
        'room_electrical' => ['label' => 'Électricité par pièce', 'refs' => [
            ['iec-60364-5-52', self::APPLIED, 'Section des câbles et chute de tension'],
            ['iec-60364-4-43', self::APPLIED, 'Calibre des disjoncteurs'],
            ['iec-60364-4-41', self::APPLIED, 'Différentiels 30 mA'],
            ['nf-c-15-100', self::METHOD, 'Nombre de prises et de points, à titre indicatif'],
            ['iec-61439-3', self::VERIFY, 'Conformité du coffret'],
        ]],
        'standalone_dc' => ['label' => 'Calculateur : courant continu', 'refs' => [
            ['iec-60364-5-52', self::APPLIED, 'Section et chute de tension'],
            ['iec-60364-4-43', self::APPLIED, 'Calibre de la protection'],
        ]],
        'standalone_ac_1p' => ['label' => 'Calculateur : alternatif monophasé', 'refs' => [
            ['iec-60364-5-52', self::APPLIED, 'Section et chute de tension'],
            ['iec-60364-4-43', self::APPLIED, 'Calibre de la protection'],
        ]],
        'standalone_ac_3p' => ['label' => 'Calculateur : alternatif triphasé', 'refs' => [
            ['iec-60364-5-52', self::APPLIED, 'Section et chute de tension'],
            ['iec-60364-4-43', self::APPLIED, 'Calibre de la protection'],
        ]],
        'standalone_lighting' => ['label' => 'Calculateur : éclairage', 'refs' => [
            ['en-12464-1', self::METHOD, 'Niveau d\'éclairage selon l\'usage'],
            ['iso-cie-8995-1', self::METHOD, 'Référence internationale équivalente'],
        ]],
        'standalone_sockets' => ['label' => 'Calculateur : prises', 'refs' => [
            ['iec-60364-4-41', self::APPLIED, 'Différentiel 30 mA'],
            ['nf-c-15-100', self::METHOD, 'Nombre de prises par circuit, à titre indicatif'],
        ]],
        'standalone_specialized' => ['label' => 'Calculateur : circuit spécialisé', 'refs' => [
            ['iec-60364-5-52', self::APPLIED, 'Section et chute de tension'],
            ['iec-60364-4-43', self::APPLIED, 'Calibre de la protection'],
        ]],
        'standalone_panel_board' => ['label' => 'Calculateur : tableau électrique', 'refs' => [
            ['iec-60364-1', self::METHOD, 'Puissance appelée et simultanéité'],
            ['iec-61439-3', self::VERIFY, 'Conformité du tableau'],
        ]],
        'standalone_earthing_rcd' => ['label' => 'Calculateur : terre et différentiel', 'refs' => [
            ['iec-60364-4-41', self::APPLIED, 'Tension de contact limite'],
            ['iec-60364-5-54', self::METHOD, 'Prise de terre'],
        ]],
        'standalone_surge_protection' => ['label' => 'Calculateur : parafoudre', 'refs' => [
            ['iec-61643-32', self::METHOD, 'Choix du parafoudre côté panneaux'],
            ['iec-62305-2', self::VERIFY, 'Analyse complète du risque de foudre'],
        ]],
        'video_surveillance' => ['label' => 'Vidéosurveillance', 'refs' => [
            ['iso-iec-11801-1', self::APPLIED, 'Longueur des liaisons réseau en cuivre'],
            ['ieee-802-3', self::APPLIED, 'Puissance envoyée aux caméras (PoE)'],
            ['iec-62676-4', self::VERIFY, 'Choix et emplacement des caméras'],
        ]],
        'access_control' => ['label' => 'Contrôle d\'accès', 'refs' => [
            ['iec-60839-11-2', self::METHOD, 'Étude et pose du contrôle d\'accès'],
        ]],
        'intrusion_alarm' => ['label' => 'Alarme intrusion', 'refs' => [
            ['en-50131-1', self::METHOD, 'Grade de sécurité et alimentation de secours'],
            ['clc-ts-50131-7', self::VERIFY, 'Emplacement et pose du matériel'],
        ]],
        'intercom' => ['label' => 'Interphonie', 'refs' => [
            ['iec-62820-3-1', self::METHOD, 'Étude et pose de l\'interphone'],
        ]],
        'fire_detection' => ['label' => 'Détection incendie', 'refs' => [
            ['en-54-4', self::METHOD, 'Alimentation et batterie de secours de la centrale'],
            ['cen-ts-54-14', self::VERIFY, 'Nombre et emplacement des détecteurs'],
        ]],
    ];

    /** Compléments quand le projet suit un profil français. */
    private const FRENCH_EXTRAS = [
        'pv_sizing' => ['ute-c-15-712-1', 'ute-c-15-712-2'],
        'compatibility' => ['ute-c-15-712-1', 'ute-c-15-712-2'],
        'charge_controller' => ['ute-c-15-712-2'],
        'electrical_calc' => ['nf-c-15-100'],
        'standalone_ac_1p' => ['nf-c-15-100'],
        'standalone_ac_3p' => ['nf-c-15-100'],
        'standalone_specialized' => ['nf-c-15-100'],
        'standalone_earthing_rcd' => ['nf-c-15-100'],
    ];

    /** @return array<int, string> */
    public static function modules(): array
    {
        return array_keys(self::MODULES);
    }

    public static function label(string $module): string
    {
        return self::MODULES[$module]['label'] ?? $module;
    }

    /**
     * Normes d'un dimensionnement, de la règle appliquée à celle qui reste à vérifier.
     *
     * @return array<int, array{id: string, code: string, edition: string, title: string, role: string, role_label: string, use: string}>
     */
    public static function forModule(?string $module, ?string $profileCode = null): array
    {
        $refs = self::MODULES[$module]['refs'] ?? [];
        if ($refs !== [] && str_starts_with((string) $profileCode, 'FR')) {
            foreach (self::FRENCH_EXTRAS[$module] ?? [] as $id) {
                $refs[] = [$id, self::VERIFY, 'Profil France : '.self::STANDARDS[$id]['summary']];
            }
        }

        return array_map(static function (array $ref): array {
            [$id, $role, $use] = $ref;
            $s = self::STANDARDS[$id];

            return ['id' => $id, 'code' => $s['code'], 'edition' => $s['edition'], 'title' => $s['title'], 'role' => $role, 'role_label' => self::ROLE_LABELS[$role], 'use' => $use];
        }, $refs);
    }

    /** @return array<int, string> identifiants des normes citées dans un texte libre */
    public static function idsIn(string $text): array
    {
        return array_keys(array_filter(self::STANDARDS, static function (array $s) use ($text): bool {
            foreach ([$s['code'], ...($s['aliases'] ?? [])] as $code) {
                if (preg_match('/(?<![\w-])'.preg_quote($code, '/').'(?!\d|-\d)/', $text) === 1) {
                    return true;
                }
            }

            return false;
        }));
    }

    /** @return array<int, array<string, mixed>> le livre complet, chaque norme avec les calculs qui la citent */
    public static function book(): array
    {
        $usedBy = [];
        foreach (self::MODULES as $module) {
            foreach ($module['refs'] as [$id, $role, $use]) {
                $usedBy[$id][] = ['calculation' => $module['label'], 'role' => $role, 'role_label' => self::ROLE_LABELS[$role], 'use' => $use];
            }
        }

        $book = [];
        foreach (self::STANDARDS as $id => $s) {
            unset($s['aliases']);
            $book[] = ['id' => $id, ...$s, 'domain_label' => self::DOMAINS[$s['domain']], 'used_by' => $usedBy[$id] ?? []];
        }

        return $book;
    }

    /** @return array<int, array{label: string, standards: array<int, array<string, string>>}> */
    public static function byCalculation(): array
    {
        return array_map(static fn (string $m): array => ['label' => self::MODULES[$m]['label'], 'standards' => self::forModule($m)], self::modules());
    }
}
