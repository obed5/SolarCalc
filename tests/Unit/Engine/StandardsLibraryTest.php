<?php

declare(strict_types=1);

namespace Tests\Unit\Engine;

use App\Engine\Standards\StandardsLibrary;
use PHPUnit\Framework\TestCase;

class StandardsLibraryTest extends TestCase
{
    /** Tout calcul présent dans le code doit être relié à au moins une norme du livre. */
    public function test_every_engine_module_has_a_standard(): void
    {
        $modules = ['access_control', 'intrusion_alarm', 'intercom', 'fire_detection', 'standalone_ac_1p', 'standalone_ac_3p'];
        foreach (glob(__DIR__.'/../../../app/Engine/*/*Engine.php') ?: [] as $file) {
            preg_match_all("/(?:moduleType: |MODULE_TYPE = |emptyResult\()'([a-z0-9_]+)'/", (string) file_get_contents($file), $m);
            array_push($modules, ...$m[1]);
        }
        $modules = array_diff(array_unique($modules), array_keys(StandardsLibrary::NON_NORMATIVE), ['standalone_installation']);

        $this->assertGreaterThan(18, count($modules));
        foreach ($modules as $module) {
            $this->assertNotEmpty(StandardsLibrary::forModule($module), "Calcul sans norme : {$module}");
        }
    }

    /** Toute norme écrite à côté d'une formule doit exister dans le livre. */
    public function test_every_formula_reference_exists_in_the_book(): void
    {
        $count = 0;
        foreach (glob(__DIR__.'/../../../app/Engine/*/*Engine.php') ?: [] as $file) {
            if (str_contains($file, 'Finance')) {
                continue;
            }
            $source = (string) file_get_contents($file);
            preg_match_all("/'standard_ref' => (.+),/", $source, $m);
            foreach ($m[1] as $ref) {
                $count++;
                if ($ref === '$standard') {
                    continue;
                }
                $this->assertNotEmpty(StandardsLibrary::idsIn($ref), 'Norme inconnue dans '.basename($file)." : {$ref}");
            }
            $this->assertSame(substr_count($source, "'expression' =>"), count($m[1]), 'Formule sans norme dans '.basename($file));
        }
        $this->assertGreaterThan(20, $count);
    }

    public function test_references_are_matched_exactly_and_the_book_is_complete(): void
    {
        $this->assertSame(['iec-60364-5-52'], StandardsLibrary::idsIn('IEC 60364-5-52'));
        $this->assertSame([], StandardsLibrary::idsIn('IEC 60364-3'));
        $this->assertSame(['iec-60364-1', 'iec-62548-1'], StandardsLibrary::idsIn('IEC 60364 / IEC 62548'));

        foreach (StandardsLibrary::book() as $s) {
            $this->assertNotEmpty($s['points'], $s['code']);
            $this->assertStringStartsWith('https://', $s['url']);
            $this->assertArrayHasKey($s['domain'], StandardsLibrary::DOMAINS);
        }
    }

    public function test_french_profile_adds_french_guides(): void
    {
        $codes = static fn (?string $profile): array => array_column(StandardsLibrary::forModule('pv_sizing', $profile), 'code');
        $this->assertNotContains('UTE C 15-712-1', $codes('CD-IEC'));
        $this->assertContains('UTE C 15-712-1', $codes('FR-NFC15100'));
    }
}
