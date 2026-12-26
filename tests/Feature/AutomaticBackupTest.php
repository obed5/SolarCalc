<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Domains\Administration\Models\BackupRecord;
use App\Domains\Administration\Services\BackupService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use ZipArchive;

class AutomaticBackupTest extends TestCase
{
    use RefreshDatabase;

    private string $copyDir;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->copyDir = storage_path('framework/testing/copie-'.uniqid());
        config(['solarcalc.backup_copy_path' => $this->copyDir]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->copyDir);
        parent::tearDown();
    }

    private function record(string $path, int $daysAgo, string $status = 'completed'): BackupRecord
    {
        Storage::disk('local')->put($path, 'x');

        return BackupRecord::create(['disk' => 'local', 'file_path' => $path, 'status' => $status, 'created_at' => now()->subDays($daysAgo)]);
    }

    public function test_command_saves_database_and_files_then_copies_the_archive(): void
    {
        Storage::disk('local')->put('datasheets/fiche.pdf', 'contenu');

        $this->artisan('app:backup')->assertSuccessful();

        $record = BackupRecord::firstOrFail();
        $this->assertSame('completed', $record->status);
        $this->assertStringStartsWith(BackupService::AUTO_PREFIX, $record->file_path);
        $this->assertSame($record->sha256_checksum, hash_file('sha256', $this->copyDir.'/'.basename($record->file_path)));

        $zip = new ZipArchive();
        $this->assertTrue($zip->open(Storage::disk('local')->path($record->file_path)));
        $this->assertStringContainsString('CREATE TABLE `quotations`', (string) $zip->getFromIndex(0));
        $this->assertSame('contenu', $zip->getFromName('fichiers/datasheets/fiche.pdf'));
        $zip->close();

        // Déjà fait aujourd'hui : la tâche horaire ne recommence pas.
        $this->artisan('app:backup --if-needed')->assertSuccessful();
        $this->assertSame(1, BackupRecord::count());
    }

    public function test_failed_copy_is_reported_and_keeps_the_original(): void
    {
        File::ensureDirectoryExists($this->copyDir);
        File::put($this->copyDir.'/fichier', 'x');
        config(['solarcalc.backup_copy_path' => $this->copyDir.'/fichier']);

        $this->artisan('app:backup')->assertFailed();

        $record = BackupRecord::firstOrFail();
        $this->assertSame('completed', $record->status);
        $this->assertStringContainsString('copie externe échouée', $record->notes);
        Storage::disk('local')->assertExists($record->file_path);
    }

    public function test_failed_dump_is_recorded_as_failed(): void
    {
        config(['solarcalc.mysqldump_binary' => 'programme-absent']);

        $this->artisan('app:backup')->assertFailed();

        $this->assertSame('failed', BackupRecord::firstOrFail()->status);
        $this->assertNull(app(BackupService::class)->lastAutomatic());
    }

    public function test_pruning_keeps_recent_minimum_and_manual_backups(): void
    {
        $manual = $this->record('backups/solarcalc_backup_ancienne.zip', 400);
        foreach (range(1, BackupService::MIN_KEPT + 2) as $i) {
            $auto[$i] = $this->record(BackupService::AUTO_PREFIX."{$i}.zip", 100 + $i);
        }

        $this->assertSame(2, app(BackupService::class)->pruneAutomatic());

        $this->assertModelExists($manual);
        $this->assertModelExists($auto[BackupService::MIN_KEPT]);
        $this->assertModelMissing($auto[BackupService::MIN_KEPT + 1]);
        Storage::disk('local')->assertMissing($auto[BackupService::MIN_KEPT + 1]->file_path);
        Storage::disk('local')->assertExists($manual->file_path);
    }
}
