<?php

declare(strict_types=1);

namespace App\Domains\Administration\Services;

use App\Domains\Administration\Models\BackupRecord;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;
use ZipArchive;

class BackupService
{
    /** Préfixe des archives automatiques : elles seules sont supprimées avec le temps. */
    public const AUTO_PREFIX = 'backups/solarcalc_auto_';

    /** Nombre de sauvegardes automatiques réussies toujours conservées, même anciennes. */
    public const MIN_KEPT = 7;

    private const COPY_FAILED = 'copie externe échouée';

    public function __construct(
        private readonly ActivityLogger $activityLogger,
    ) {}

    public function createMysqlBackup(?User $actor, ?string $notes = null, bool $automatic = false): BackupRecord
    {
        $timestamp = now()->format('Ymd_His');
        $relativeZip = ($automatic ? self::AUTO_PREFIX : 'backups/solarcalc_backup_')."{$timestamp}.zip";

        $record = BackupRecord::create([
            'organization_id' => $actor?->organization_id,
            'initiated_by' => $actor?->id,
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
                '--no-tablespaces',
                '--default-character-set=utf8mb4',
                '--result-file='.$tmpSqlPath,
                $dbName,
            ];

            $env = $dbPass !== '' ? ['MYSQL_PWD' => $dbPass] : [];
            if (PHP_OS_FAMILY === 'Windows') {
                // Sans SystemRoot (souvent absent sous le serveur web), Windows refuse d'ouvrir la connexion (erreur 10106).
                $env['SystemRoot'] = getenv('SystemRoot') ?: ($_SERVER['SystemRoot'] ?? 'C:\\Windows');
            }
            $process = new Process($args, null, $env);
            $process->setTimeout(600);
            $process->run();

            if (! $process->isSuccessful() || ! is_file($tmpSqlPath)) {
                Log::error('SolarCalc mysqldump failed', [
                    'exit_code' => $process->getExitCode(),
                    'stderr' => mb_substr($process->getErrorOutput(), 0, 500),
                ]);
                throw new \RuntimeException('L\'exécution de mysqldump a échoué. Consultez les journaux serveur.');
            }

            if (! $this->dumpIsComplete($tmpSqlPath)) {
                throw new \RuntimeException('Le fichier produit par mysqldump est incomplet.');
            }

            $zip = new ZipArchive();
            if ($zip->open($zipFullPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                throw new \RuntimeException('Impossible de créer l\'archive ZIP de sauvegarde.');
            }
            $zip->addFile($tmpSqlPath, "solarcalc_{$timestamp}.sql");
            // Fichiers importés (plans, fiches techniques, logo, rapports) : absents de la base.
            foreach (Storage::disk('local')->allFiles() as $file) {
                if (! str_starts_with($file, 'backups/') && basename($file) !== '.gitignore') {
                    $zip->addFile(Storage::disk('local')->path($file), 'fichiers/'.$file);
                }
            }
            if (! $zip->close()) {
                throw new \RuntimeException('L\'archive ZIP de sauvegarde n\'a pas pu être écrite.');
            }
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
            $this->copyOffDisk($record, $zipFullPath, $sha256);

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

    public function lastAutomatic(): ?BackupRecord
    {
        return $this->automatic()->where('status', 'completed')->latest('created_at')->latest('id')->first();
    }

    public function copyFailed(BackupRecord $record): bool
    {
        return str_contains((string) $record->notes, self::COPY_FAILED);
    }

    /** Supprime les sauvegardes automatiques trop anciennes ; les sauvegardes manuelles ne sont jamais touchées. */
    public function pruneAutomatic(): int
    {
        $kept = $this->automatic()->where('status', 'completed')
            ->latest('created_at')->latest('id')->limit(self::MIN_KEPT)->pluck('id');
        $old = $this->automatic()->whereNotIn('id', $kept)
            ->where('created_at', '<', now()->subDays(max(1, (int) config('solarcalc.backup_keep_days', 30))))
            ->get();

        foreach ($old as $record) {
            Storage::disk('local')->delete($record->file_path);
            $copy = $this->copyPath($record);
            if ($copy !== null && is_file($copy)) {
                @unlink($copy);
            }
            $record->delete();
        }

        return $old->count();
    }

    /** @return Builder<BackupRecord> */
    private function automatic(): Builder
    {
        return BackupRecord::query()->whereLike('file_path', str_replace('_', '\\_', self::AUTO_PREFIX).'%');
    }

    private function copyPath(BackupRecord $record): ?string
    {
        $dir = trim((string) config('solarcalc.backup_copy_path'));

        return $dir === '' ? null : rtrim($dir, '/\\').DIRECTORY_SEPARATOR.basename($record->file_path);
    }

    /** Copie l'archive vers un autre disque et vérifie son empreinte. Un échec est signalé sans perdre l'original. */
    private function copyOffDisk(BackupRecord $record, string $zipFullPath, ?string $sha256): void
    {
        $target = $this->copyPath($record);
        if ($target === null) {
            return;
        }

        $ok = (is_dir(dirname($target)) || @mkdir(dirname($target), 0700, true))
            && @copy($zipFullPath, $target)
            && hash_file('sha256', $target) === $sha256;

        if (! $ok) {
            Log::error('SolarCalc backup copy failed', ['target' => $target]);
        }
        $record->update(['notes' => $record->notes.' · '.($ok ? 'copie externe vérifiée' : self::COPY_FAILED)]);
    }

    private function dumpIsComplete(string $path): bool
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return false;
        }
        fseek($handle, -min(200, (int) filesize($path)), SEEK_END);
        $tail = (string) stream_get_contents($handle);
        fclose($handle);

        return str_contains($tail, '-- Dump completed');
    }
}
