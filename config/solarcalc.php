<?php

return [
    'engine_version' => '1.0.0',
    'demo_mode' => env('SOLARCALC_DEMO_MODE', true),
    'mysqldump_binary' => env('SOLARCALC_MYSQLDUMP_BINARY', 'mysqldump'),
    'default_exchange_rate_usd_cdf' => (float) env('SOLARCALC_DEFAULT_USD_CDF', 2850.00),
    'regulatory_disclaimer' => 'Estimation d\'aide au dimensionnement — Ne constitue pas une validation réglementaire. Tout résultat et schéma doit être vérifié et visé par un ingénieur électricien habilité conformément aux normes applicables localement.',
];
