<?php

declare(strict_types=1);

namespace App\Domains\Administration\Services;

use App\Domains\Administration\Models\BackupRecord;
use App\Models\User;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;
use ZipArchive;

class BackupService
{
    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    public function createMysqlBackup(User $actor, ?string $notes = null): BackupRecord
    {
        $timestamp = now()->format('Ymd_His');
        $relativeZip = "backups/solarcalc_backup_{$timestamp}.zip";

        $record = BackupRecord::create([
            'organization_id' => $actor->organization_id,
            'initiated_by' => $actor->id,
            'disk' => 'local',
            'file_path' => $relativeZip,
            'status' => 'pending',
            'notes' => $notes ?? 'Sauvegarde manuelle MySQL',
            'created_at' => now(),
        ]);

        try {
            Storage::disk('local')->makeDirectory('backups');
            $zipFullPath = Storage::disk('local')->path($relativeZip);
            $tmpSqlPath = Storage::disk('local')->path("backups/tmp_{$timestamp}.sql");

            $mysqldump = (string) config('solarcalc.mysqldump_binary', 'mysqldump');
            $dbHost = (string) config('database.connections.mysql.host', '127.0.0.1');
            $dbPort = (string) config('database.connections.mysql.port', '3306');
            $dbName = (string) config('database.connections.mysql.database', 'solarcalc');
            $dbUser = (string) config('database.connections.mysql.username', 'root');
            $dbPass = (string) config('database.connections.mysql.password', '');

            $args = [
                $mysqldump,
                '--host='.$dbHost,
                '--port='.$dbPort,
                '--user='.$dbUser,
                '--single-transaction',
                '--routines',
                '--triggers',
                $dbName,
            ];
            if ($dbPass !== '') {
                $args[] = '--password='.$dbPass;
            }

            $process = new Process($args);
            $process->setTimeout(120);
            $process->run();

            if (! $process->isSuccessful()) {
                throw new \RuntimeException('mysqldump a échoué : '.$process->getErrorOutput());
            }

            file_put_contents($tmpSqlPath, $process->getOutput());

            $zip = new ZipArchive();
            if ($zip->open($zipFullPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                throw new \RuntimeException('Impossible de créer l\'archive ZIP de sauvegarde.');
            }
            $zip->addFile($tmpSqlPath, "solarcalc_{$timestamp}.sql");
            $zip->close();
            @unlink($tmpSqlPath);

            $size = (int) filesize($zipFullPath);
            $sha256 = hash_file('sha256', $zipFullPath) ?: null;

            $record->update([
                'file_size_bytes' => $size,
                'sha256_checksum' => $sha256,
                'status' => 'completed',
                'completed_at' => now(),
            ]);

            $this->activityLogger->log(
                action: 'backup.completed',
                description: "Sauvegarde MySQL créée ({$relativeZip}, ".round($size / 1024, 1).' Ko)',
                subject: $record,
                actor: $actor,
            );
        } catch (\Throwable $e) {
            $record->update([
                'status' => 'failed',
                'notes' => mb_substr($e->getMessage(), 0, 1000),
                'completed_at' => now(),
            ]);
        }

        return $record->refresh();
    }
}
