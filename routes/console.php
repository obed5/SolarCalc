<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Serveur : exécuté par le cron « schedule:run ». Sur un PC Windows, voir scripts/planifier-sauvegarde.ps1.
Schedule::command('app:backup')->dailyAt('01:30')->withoutOverlapping();
