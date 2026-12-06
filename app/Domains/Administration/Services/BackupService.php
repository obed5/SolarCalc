<?php

declare(strict_types=1);

namespace App\Domains\Administration\Services;

use App\Domains\Administration\Models\BackupRecord;
use App\Models\User;
use Illuminate\Support\Facades\Log;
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

        $tmpSqlPath = null;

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

            // Security P0 fix: pass DB password via MYSQL_PWD env (never in CLI args) and stream directly to --result-file
            $args = [
                $mysqldump,
                '--host='.$dbHost,
                '--port='.$dbPort,
                '--user='.$dbUser,
                '--single-transaction',
                '--routines',
                '--triggers',
                '--result-file='.$tmpSqlPath,
                $dbName,
            ];

            $env = $dbPass !== '' ? ['MYSQL_PWD' => $dbPass] : null;
            $process = new Process($args, null, $env);
            $process->setTimeout(120);
            $process->run();

            if (! $process->isSuccessful() || ! is_file($tmpSqlPath)) {
                Log::error('SolarCalc mysqldump failed', [
                    'exit_code' => $process->getExitCode(),
                    'stderr' => mb_substr($process->getErrorOutput(), 0, 500),
                ]);
                throw new \RuntimeException('L\'exécution de mysqldump a échoué. Consultez les journaux serveur.');
            }

            $zip = new ZipArchive();
            if ($zip->open($zipFullPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                throw new \RuntimeException('Impossible de créer l\'archive ZIP de sauvegarde.');
            }
            $zip->addFile($tmpSqlPath, "solarcalc_{$timestamp}.sql");
            $zip->close();
            @unlink($tmpSqlPath);
            $tmpSqlPath = null;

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
            if ($tmpSqlPath && is_file($tmpSqlPath)) {
                @unlink($tmpSqlPath);
            }
            Log::error('SolarCalc backup failed', ['message' => $e->getMessage()]);
            $record->update([
                'status' => 'failed',
                'notes' => 'Échec de la sauvegarde MySQL (détails dans les journaux serveur).',
                'completed_at' => now(),
            ]);
        }

        return $record->refresh();
    }
}
