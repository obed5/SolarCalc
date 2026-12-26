<?php

return [
    'engine_version' => \App\Engine\Support\EngineVersion::CURRENT,
    'demo_mode' => env('SOLARCALC_DEMO_MODE', true),
    'allow_registration' => (bool) env('SOLARCALC_ALLOW_REGISTRATION', false),
    // Entreprise qui tient le catalogue et la bibliothèque communs ; vide = première organisation créée.
    'owner_organization_id' => env('SOLARCALC_OWNER_ORGANIZATION_ID'),
    'mysqldump_binary' => env('SOLARCALC_MYSQLDUMP_BINARY', 'mysqldump'),
    // Second emplacement des sauvegardes (autre disque ou partage) ; vide = pas de copie.
    'backup_copy_path' => env('SOLARCALC_BACKUP_COPY_PATH'),
    'backup_keep_days' => (int) env('SOLARCALC_BACKUP_KEEP_DAYS', 30),
    'default_exchange_rate_usd_cdf' => (float) env('SOLARCALC_DEFAULT_USD_CDF', 2850.00),
    'regulatory_disclaimer' => 'Estimation d\'aide au dimensionnement — Ne constitue pas une validation réglementaire. Tout résultat et schéma doit être vérifié et visé par un ingénieur électricien habilité conformément aux normes applicables localement.',
];
