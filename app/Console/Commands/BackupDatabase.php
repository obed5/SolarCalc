<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Domains\Administration\Services\BackupService;
use Illuminate\Console\Command;

/** Sauvegarde automatique (base + fichiers importés), copie externe et suppression des plus anciennes. */
class BackupDatabase extends Command
{
    protected $signature = 'app:backup
        {--if-needed : Ne rien faire si une sauvegarde automatique a réussi il y a moins de 20 heures}';

    protected $description = 'Sauvegarde la base et les fichiers, copie l’archive et supprime les plus anciennes';

    public function handle(BackupService $backups): int
    {
        $last = $backups->lastAutomatic();
        if ($this->option('if-needed') && $last !== null && $last->created_at->gt(now()->subHours(20))) {
            $this->info('Sauvegarde déjà faite récemment : '.$last->file_path);

            return self::SUCCESS;
        }

        $record = $backups->createMysqlBackup(null, 'Sauvegarde automatique', automatic: true);
        if ($record->status !== 'completed') {
            $this->error((string) $record->notes);

            return self::FAILURE;
        }
        $this->info(sprintf('%s (%s Ko)', $record->file_path, round($record->file_size_bytes / 1024, 1)));
        $this->info($backups->pruneAutomatic().' ancienne(s) sauvegarde(s) supprimée(s).');

        if ($backups->copyFailed($record)) {
            $this->error((string) $record->notes);

            return self::FAILURE;
        }

        return self::SUCCESS;
    }
}
