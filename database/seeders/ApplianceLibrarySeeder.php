<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Domains\EnergyConsumption\Models\ApplianceTemplate;
use Illuminate\Database\Seeder;

/**
 * Bibliothèque d'appareils d'usage courant (maison, bureau, commerce, santé, atelier, pompage).
 *
 *   php artisan db:seed --class=ApplianceLibrarySeeder --force
 *
 * Valeurs INDICATIVES de départ, toutes modifiables : on sélectionne l'appareil puis on ajuste la
 * puissance à la plaque signalétique et la durée à l'usage réel. Le facteur d'utilisation (ku) traduit
 * le cycle réel (un réfrigérateur ne tourne pas à pleine puissance 24 h/24) ; le facteur de démarrage
 * la pointe des moteurs et compresseurs que l'onduleur doit encaisser.
 *
 * Relance sans risque : ajoute les appareils absents, ne modifie jamais un appareil existant.
 */
class ApplianceLibrarySeeder extends Seeder
{
    private const NOTE = 'Valeur indicative : ajuster à la plaque signalétique et à l\'usage réel.';

    private const MOTOR_NOTE = 'Valeur indicative. Pour un moteur, retenir la puissance électrique absorbée (P1) de la plaque, pas la puissance mécanique.';

    /**
     * [nom, catégorie, AC/DC, W, cos φ, k démarrage, h/j, ku, période, priorité, note?]
     *
     * @var list<array{0:string,1:string,2:string,3:float|int,4:float|int,5:float|int,6:float|int,7:float|int,8:string,9:string,10?:string}>
     */
    private const ITEMS = [
        // Éclairage
        ['Ampoule LED 9 W', 'lighting', 'AC', 9, 0.9, 1, 5, 1, 'night', 'normal'],
        ['Ampoule LED 15 W', 'lighting', 'AC', 15, 0.9, 1, 5, 1, 'night', 'normal'],
        ['Tube LED 18 W (réglette 120 cm)', 'lighting', 'AC', 18, 0.9, 1, 8, 1, 'day', 'normal'],
        ['Projecteur LED extérieur 50 W', 'lighting', 'AC', 50, 0.9, 1, 11, 1, 'night', 'normal'],
        ['Ampoule fluocompacte 20 W', 'lighting', 'AC', 20, 0.6, 1, 5, 1, 'night', 'normal'],
        ['Ampoule à incandescence 60 W', 'lighting', 'AC', 60, 1, 1, 5, 1, 'night', 'normal', 'À remplacer par une LED dans une étude solaire (≈ 8 fois moins d\'énergie).'],
        ['Ampoule LED 12 V DC 5 W', 'lighting', 'DC', 5, 1, 1, 5, 1, 'night', 'normal'],

        // Froid
        ['Réfrigérateur simple 150 L', 'cooling', 'AC', 150, 0.8, 5, 24, 0.35, 'all', 'normal'],
        ['Réfrigérateur-congélateur combiné 250 L', 'cooling', 'AC', 200, 0.8, 5, 24, 0.4, 'all', 'normal'],
        ['Réfrigérateur technologie inverter', 'cooling', 'AC', 100, 0.9, 1.5, 24, 0.4, 'all', 'normal', 'Compresseur à vitesse variable : faible pointe au démarrage.'],
        ['Congélateur coffre 200 L', 'cooling', 'AC', 150, 0.8, 5, 24, 0.4, 'all', 'normal'],
        ['Congélateur coffre 400 L', 'cooling', 'AC', 250, 0.8, 5, 24, 0.45, 'all', 'normal'],
        ['Vitrine réfrigérée à boissons', 'cooling', 'AC', 350, 0.8, 5, 24, 0.5, 'all', 'normal'],
        ['Fontaine à eau chaud / froid', 'cooling', 'AC', 550, 0.95, 2, 24, 0.15, 'all', 'deferrable'],
        ['Réfrigérateur solaire DC 12/24 V', 'cooling', 'DC', 60, 1, 1, 24, 0.4, 'all', 'normal'],

        // Informatique, bureau, multimédia
        ['Télévision LED 32"', 'it_office', 'AC', 50, 0.9, 1, 5, 1, 'night', 'normal'],
        ['Télévision LED 55"', 'it_office', 'AC', 120, 0.9, 1, 5, 1, 'night', 'normal'],
        ['Décodeur TV / parabole', 'it_office', 'AC', 15, 0.9, 1, 5, 1, 'night', 'normal'],
        ['Ordinateur portable', 'it_office', 'AC', 65, 0.9, 1, 8, 0.7, 'day', 'normal'],
        ['Ordinateur de bureau + écran', 'it_office', 'AC', 200, 0.9, 1, 8, 0.6, 'day', 'normal'],
        ['Imprimante laser', 'it_office', 'AC', 400, 0.9, 1, 8, 0.1, 'day', 'deferrable', 'Forte puissance à l\'impression, très faible en veille : ku bas.'],
        ['Imprimante jet d\'encre', 'it_office', 'AC', 30, 0.9, 1, 8, 0.2, 'day', 'deferrable'],
        ['Photocopieur', 'it_office', 'AC', 1200, 0.9, 1, 8, 0.15, 'day', 'deferrable'],
        ['Vidéoprojecteur', 'it_office', 'AC', 250, 0.9, 1, 3, 1, 'day', 'normal'],
        ['Routeur Wi-Fi / box internet', 'it_office', 'AC', 12, 0.9, 1, 24, 1, 'all', 'critical'],
        ['Chargeur de téléphone', 'it_office', 'AC', 10, 0.9, 1, 3, 1, 'night', 'normal'],
        ['Caméra de surveillance IP', 'it_office', 'AC', 6, 0.9, 1, 24, 1, 'all', 'critical'],
        ['Enregistreur vidéo (NVR / DVR)', 'it_office', 'AC', 30, 0.9, 1, 24, 1, 'all', 'critical'],
        ['Serveur informatique / baie réseau', 'it_office', 'AC', 300, 0.95, 1, 24, 0.6, 'all', 'critical'],
        ['Système son / sonorisation', 'it_office', 'AC', 100, 0.9, 1, 3, 0.6, 'day', 'deferrable'],
        ['Radio', 'it_office', 'AC', 10, 0.9, 1, 4, 1, 'day', 'normal'],
        ['Terminal de paiement / caisse', 'it_office', 'AC', 40, 0.9, 1, 10, 1, 'day', 'critical'],

        // Climatisation et ventilation
        ['Ventilateur sur pied', 'hvac', 'AC', 60, 0.85, 2, 8, 1, 'all', 'normal'],
        ['Ventilateur de plafond', 'hvac', 'AC', 75, 0.85, 2, 8, 1, 'all', 'normal'],
        ['Extracteur d\'air', 'hvac', 'AC', 40, 0.85, 2, 8, 1, 'day', 'normal'],
        ['Climatiseur split 1 CV (9 000 BTU)', 'hvac', 'AC', 900, 0.85, 3, 6, 0.6, 'day', 'deferrable'],
        ['Climatiseur split 1,5 CV (12 000 BTU)', 'hvac', 'AC', 1300, 0.85, 3, 6, 0.6, 'day', 'deferrable'],
        ['Climatiseur split 2 CV (18 000 BTU)', 'hvac', 'AC', 1800, 0.85, 3, 6, 0.6, 'day', 'deferrable'],
        ['Climatiseur inverter 1,5 CV', 'hvac', 'AC', 1100, 0.95, 1.5, 6, 0.5, 'day', 'deferrable', 'Compresseur à vitesse variable : pointe de démarrage réduite.'],

        // Moteurs et pompes
        ['Pompe à eau de surface 0,75 kW', 'motor', 'AC', 750, 0.8, 4, 2, 1, 'day', 'normal', self::MOTOR_NOTE],
        ['Pompe immergée 1,1 kW', 'motor', 'AC', 1100, 0.8, 4, 4, 1, 'day', 'normal', self::MOTOR_NOTE],
        ['Pompe immergée 2,2 kW', 'motor', 'AC', 2200, 0.8, 4, 4, 1, 'day', 'normal', self::MOTOR_NOTE],
        ['Surpresseur domestique 0,75 kW', 'motor', 'AC', 750, 0.8, 4, 3, 0.3, 'all', 'normal', self::MOTOR_NOTE],
        ['Moulin à grains 2,2 kW', 'motor', 'AC', 2200, 0.8, 5, 2, 0.8, 'day', 'deferrable', self::MOTOR_NOTE],
        ['Compresseur d\'air 1,5 kW', 'motor', 'AC', 1500, 0.8, 5, 1, 0.6, 'day', 'deferrable', self::MOTOR_NOTE],
        ['Portail motorisé', 'motor', 'AC', 300, 0.8, 3, 0.2, 1, 'all', 'normal'],

        // Cuisine
        ['Bouilloire électrique', 'kitchen', 'AC', 2000, 1, 1, 0.25, 1, 'day', 'deferrable'],
        ['Four à micro-ondes', 'kitchen', 'AC', 1000, 0.95, 1, 0.3, 1, 'day', 'deferrable'],
        ['Plaque de cuisson électrique', 'kitchen', 'AC', 1500, 1, 1, 1, 0.7, 'day', 'deferrable'],
        ['Cuiseur à riz', 'kitchen', 'AC', 700, 1, 1, 1, 0.6, 'day', 'deferrable'],
        ['Mixeur / blender', 'kitchen', 'AC', 400, 0.85, 2, 0.2, 1, 'day', 'deferrable'],
        ['Cafetière électrique', 'kitchen', 'AC', 800, 1, 1, 0.5, 0.6, 'day', 'deferrable'],
        ['Four électrique', 'kitchen', 'AC', 2000, 1, 1, 0.5, 0.6, 'day', 'deferrable'],
        ['Hotte aspirante', 'kitchen', 'AC', 150, 0.85, 2, 1, 1, 'day', 'normal'],

        // Santé
        ['Réfrigérateur à vaccins', 'medical', 'AC', 60, 0.9, 4, 24, 0.5, 'all', 'critical'],
        ['Concentrateur d\'oxygène', 'medical', 'AC', 350, 0.9, 2, 12, 1, 'all', 'critical'],
        ['Couveuse néonatale', 'medical', 'AC', 400, 0.95, 1, 24, 0.5, 'all', 'critical'],
        ['Microscope', 'medical', 'AC', 30, 0.9, 1, 4, 1, 'day', 'normal'],
        ['Centrifugeuse de laboratoire', 'medical', 'AC', 150, 0.85, 3, 1, 1, 'day', 'normal'],
        ['Autoclave / stérilisateur', 'medical', 'AC', 2000, 1, 1, 1, 0.7, 'day', 'normal'],
        ['Échographe', 'medical', 'AC', 300, 0.9, 1, 3, 1, 'day', 'critical'],
        ['Aspirateur chirurgical', 'medical', 'AC', 200, 0.85, 3, 1, 1, 'day', 'critical'],
        ['Lampe d\'examen LED', 'medical', 'AC', 50, 0.9, 1, 6, 1, 'all', 'normal'],

        // Atelier
        ['Perceuse électrique', 'process', 'AC', 700, 0.85, 2, 0.5, 0.7, 'day', 'deferrable'],
        ['Meuleuse d\'angle', 'process', 'AC', 900, 0.85, 2, 0.5, 0.7, 'day', 'deferrable'],
        ['Scie circulaire', 'process', 'AC', 1400, 0.85, 3, 0.5, 0.7, 'day', 'deferrable'],
        ['Poste à souder à l\'arc (inverter)', 'process', 'AC', 3000, 0.9, 2, 1, 0.5, 'day', 'deferrable'],
        ['Machine à coudre électrique', 'process', 'AC', 100, 0.85, 2, 6, 0.6, 'day', 'normal'],

        // Divers
        ['Fer à repasser', 'other', 'AC', 1200, 1, 1, 0.5, 0.5, 'day', 'deferrable'],
        ['Machine à laver', 'other', 'AC', 500, 0.85, 3, 1, 0.6, 'day', 'deferrable'],
        ['Chauffe-eau électrique 50 L', 'other', 'AC', 1500, 1, 1, 2, 0.7, 'day', 'deferrable'],
        ['Aspirateur', 'other', 'AC', 1000, 0.9, 2, 0.5, 1, 'day', 'deferrable'],
        ['Sèche-cheveux', 'other', 'AC', 1200, 1, 1, 0.3, 1, 'day', 'deferrable'],
        ['Tondeuse à cheveux', 'other', 'AC', 15, 0.9, 1, 6, 1, 'day', 'normal'],
        ['Clôture électrique', 'other', 'AC', 10, 0.9, 1, 24, 1, 'all', 'critical'],
    ];

    public function run(): void
    {
        $created = 0;
        foreach (self::ITEMS as $row) {
            [$name, $category, $loadType, $power, $pf, $startup, $hours, $ku, $period, $priority] = $row;
            $template = ApplianceTemplate::firstOrCreate(
                ['organization_id' => null, 'name' => $name],
                [
                    'category' => $category,
                    'load_type' => $loadType,
                    'rated_power_w' => $power,
                    'power_factor' => $pf,
                    'startup_factor' => $startup,
                    'daily_hours' => $hours,
                    'utilization_factor' => $ku,
                    'period' => $period,
                    'priority' => $priority,
                    'notes' => $row[10] ?? self::NOTE,
                    'is_active' => true,
                ],
            );
            $created += $template->wasRecentlyCreated ? 1 : 0;
        }

        $this->command?->info(sprintf('Bibliothèque d\'appareils : %d ajouté(s), %d déjà présent(s).', $created, count(self::ITEMS) - $created));
    }
}
