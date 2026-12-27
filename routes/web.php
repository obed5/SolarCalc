<?php

declare(strict_types=1);

use App\Domains\Administration\Controllers\AdminController;
use App\Domains\Buildings\Controllers\BuildingController;
use App\Domains\ElectricalCalculations\Controllers\ElectricalStudyController;
use App\Domains\ElectricalCalculations\Controllers\RoomElectricalController;
use App\Domains\ElectricalCalculations\Controllers\StandaloneCalculatorController;
use App\Domains\ElectricalDesign\Controllers\DiagramController;
use App\Domains\EnergyConsumption\Controllers\ApplianceLibraryController;
use App\Domains\EnergyConsumption\Controllers\EnergyStudyController;
use App\Domains\EquipmentCatalog\Controllers\EquipmentController;
use App\Domains\EquipmentCatalog\Controllers\EquipmentSpreadsheetController;
use App\Domains\Invoicing\Controllers\InvoiceController;
use App\Domains\LowVoltage\Controllers\LowVoltageStudyController;
use App\Domains\Projects\Controllers\ClientController;
use App\Domains\Projects\Controllers\ProjectController;
use App\Domains\Quotations\Controllers\QuotationController;
use App\Domains\Reports\Controllers\ReportController;
use App\Domains\Simulation\Controllers\SimulationController;
use App\Domains\SolarSizing\Controllers\QuickSizingController;
use App\Domains\SolarSizing\Controllers\SolarStudyController;
use App\Domains\Standards\Controllers\StandardsController;
use App\Http\Controllers\DashboardController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return auth()->check()
        ? redirect()->route('dashboard')
        : redirect()->route('login');
})->name('home');

Route::middleware(['auth', 'org.context'])->group(function (): void {
    Route::get('/dashboard', DashboardController::class)->name('dashboard');
    Route::get('/style-guide', fn () => Inertia::render('StyleGuide/Index'))->name('style-guide');

    // Independent Calculators (accessible without creating a project)
    Route::get('/calculators', [StandaloneCalculatorController::class, 'index'])->name('calculators.index');
    Route::post('/calculators/run', [StandaloneCalculatorController::class, 'run'])
        ->middleware('throttle:heavy-compute')
        ->name('calculators.run');

    Route::resource('clients', ClientController::class)
        ->only(['index', 'store', 'update', 'destroy']);

    Route::resource('projects', ProjectController::class)
        ->only(['index', 'store', 'show', 'update', 'destroy']);
    Route::post('/projects/{project}/duplicate', [ProjectController::class, 'duplicate'])->name('projects.duplicate');
    Route::post('/projects/{project}/archive', [ProjectController::class, 'archive'])->name('projects.archive');
    Route::post('/projects/{project}/restore', [ProjectController::class, 'restore'])->name('projects.restore');
    Route::post('/projects/{project}/variants', [ProjectController::class, 'storeVariant'])->name('projects.variants.store');
    Route::delete('/projects/{project}/variants/{variant}', [ProjectController::class, 'destroyVariant'])->name('projects.variants.destroy');
    Route::get('/projects/{project}/export/excel', [ProjectController::class, 'exportExcel'])
        ->middleware('throttle:exports')
        ->name('projects.export.excel');

    // Catalogue ↔ Excel (avant la ressource)
    Route::get('/catalog/export', [EquipmentSpreadsheetController::class, 'export'])
        ->middleware('throttle:exports')
        ->name('catalog.export');
    Route::get('/catalog/import', [EquipmentSpreadsheetController::class, 'show'])->name('catalog.import');
    Route::post('/catalog/import', [EquipmentSpreadsheetController::class, 'upload'])
        ->middleware('throttle:uploads')
        ->name('catalog.import.upload');
    Route::post('/catalog/import/apply', [EquipmentSpreadsheetController::class, 'apply'])->name('catalog.import.apply');
    Route::resource('catalog', EquipmentController::class)
        ->parameters(['catalog' => 'equipment'])
        ->only(['index', 'store', 'update', 'destroy']);
    Route::get('/catalog/{equipment}/datasheet', [EquipmentController::class, 'downloadDatasheet'])
        ->name('catalog.datasheet');
    Route::resource('appliance-library', ApplianceLibraryController::class)
        ->parameters(['appliance-library' => 'applianceTemplate'])
        ->only(['index', 'store', 'update', 'destroy']);

    Route::prefix('/projects/{project}/buildings')->name('projects.buildings.')->group(function (): void {
        Route::post('/', [BuildingController::class, 'store'])->name('store');
        Route::get('/{building}', [BuildingController::class, 'show'])->name('show');
        Route::put('/{building}', [BuildingController::class, 'update'])->name('update');
        Route::delete('/{building}', [BuildingController::class, 'destroy'])->name('destroy');

        // Energy Consumption Study
        Route::get('/{building}/energy', [EnergyStudyController::class, 'show'])->name('energy.show');
        Route::post('/{building}/energy/appliances', [EnergyStudyController::class, 'storeAppliance'])->name('energy.appliances.store');
        Route::put('/{building}/energy/appliances/{appliance}', [EnergyStudyController::class, 'updateAppliance'])->name('energy.appliances.update');
        Route::delete('/{building}/energy/appliances/{appliance}', [EnergyStudyController::class, 'destroyAppliance'])->name('energy.appliances.destroy');
        Route::post('/{building}/energy/run', [EnergyStudyController::class, 'run'])->name('energy.run');

        // Solar Sizing, Batteries, Charge Controllers (MPPT/PWM) & Compatibility
        Route::get('/{building}/solar', [SolarStudyController::class, 'show'])->name('solar.show');
        Route::post('/{building}/solar/pv', [SolarStudyController::class, 'runPv'])->name('solar.pv.run');
        Route::post('/{building}/solar/battery', [SolarStudyController::class, 'runBattery'])->name('solar.battery.run');
        Route::post('/{building}/solar/charge-controller', [SolarStudyController::class, 'runChargeController'])->name('solar.charge-controller.run');
        Route::post('/{building}/solar/compatibility', [SolarStudyController::class, 'runCompatibility'])->name('solar.compatibility.run');
        Route::post('/{building}/solar/financial', [SolarStudyController::class, 'runFinancial'])->name('solar.financial.run');

        // Electrical Calculations (IEC 60364 / 60909)
        Route::get('/{building}/electrical', [ElectricalStudyController::class, 'show'])->name('electrical.show');
        Route::post('/{building}/electrical/circuits', [ElectricalStudyController::class, 'storeCircuit'])->name('electrical.circuits.store');
        Route::put('/{building}/electrical/circuits/{circuit}', [ElectricalStudyController::class, 'updateCircuit'])->name('electrical.circuits.update');
        Route::delete('/{building}/electrical/circuits/{circuit}', [ElectricalStudyController::class, 'destroyCircuit'])->name('electrical.circuits.destroy');
        Route::post('/{building}/electrical/run', [ElectricalStudyController::class, 'run'])->name('electrical.run');

        // Étude électrique pièce par pièce
        Route::get('/{building}/rooms', [RoomElectricalController::class, 'show'])->name('rooms.show');
        Route::post('/{building}/rooms/run', [RoomElectricalController::class, 'run'])->name('rooms.run');

        // Courants faibles (vidéosurveillance, contrôle d'accès, alarme, interphone, détection incendie)
        Route::get('/{building}/low-voltage', [LowVoltageStudyController::class, 'show'])->name('low-voltage.show');
        Route::post('/{building}/low-voltage/{system}', [LowVoltageStudyController::class, 'run'])->name('low-voltage.run');
        Route::post('/{building}/low-voltage/{system}/energy', [LowVoltageStudyController::class, 'syncEnergy'])->name('low-voltage.energy');

        // Hourly Simulation (24h / 8760h)
        Route::get('/{building}/simulation', [SimulationController::class, 'show'])->name('simulation.show');
        Route::post('/{building}/simulation/run', [SimulationController::class, 'run'])
            ->middleware('throttle:heavy-compute')
            ->name('simulation.run');

        // Electrical Schematics & Architectural Floorplans (10 families + floorplan)
        Route::get('/{building}/diagrams', [DiagramController::class, 'index'])->name('diagrams.index');
        Route::post('/{building}/diagrams', [DiagramController::class, 'store'])->name('diagrams.store');
        Route::get('/{building}/diagrams/{diagram}', [DiagramController::class, 'show'])->name('diagrams.show');
        Route::post('/{building}/diagrams/{diagram}/versions', [DiagramController::class, 'saveVersion'])->name('diagrams.versions.store');
        Route::post('/{building}/diagrams/{diagram}/duplicate', [DiagramController::class, 'duplicate'])->name('diagrams.duplicate');
        Route::post('/{building}/diagrams/{diagram}/auto-generate', [DiagramController::class, 'autoGenerate'])->name('diagrams.auto-generate');
        Route::post('/{building}/diagrams/{diagram}/underlay', [DiagramController::class, 'uploadUnderlay'])
            ->middleware('throttle:uploads')
            ->name('diagrams.underlay.store');
        Route::get('/{building}/diagrams/{diagram}/underlay', [DiagramController::class, 'showUnderlay'])->name('diagrams.underlay.show');
        Route::get('/{building}/diagrams/{diagram}/export/pdf', [DiagramController::class, 'exportPdf'])
            ->middleware('throttle:exports')
            ->name('diagrams.export.pdf');
        Route::delete('/{building}/diagrams/{diagram}', [DiagramController::class, 'destroy'])->name('diagrams.destroy');
    });

    // Quotations (USD / CDF)
    Route::get('/quotations', [QuotationController::class, 'index'])->name('quotations.index');
    Route::post('/quotations', [QuotationController::class, 'store'])->name('quotations.store');
    Route::get('/quotations/{quotation}', [QuotationController::class, 'show'])->name('quotations.show');
    Route::put('/quotations/{quotation}', [QuotationController::class, 'update'])->name('quotations.update');
    Route::post('/quotations/{quotation}/sent', [QuotationController::class, 'markSent'])->name('quotations.sent');
    Route::post('/quotations/{quotation}/items', [QuotationController::class, 'addItem'])->name('quotations.items.store');
    Route::put('/quotations/{quotation}/items/{item}', [QuotationController::class, 'updateItem'])->name('quotations.items.update');
    Route::post('/quotations/{quotation}/sync-diagram-bom', [QuotationController::class, 'syncDiagramBom'])->name('quotations.sync-diagram-bom');
    Route::get('/quotations/{quotation}/export/excel', [QuotationController::class, 'exportExcel'])
        ->middleware('throttle:exports')
        ->name('quotations.export.excel');
    Route::delete('/quotations/{quotation}/items/{item}', [QuotationController::class, 'removeItem'])->name('quotations.items.destroy');
    Route::delete('/quotations/{quotation}', [QuotationController::class, 'destroy'])->name('quotations.destroy');
    Route::get('/quotations/{quotation}/export/pdf', [InvoiceController::class, 'exportQuotationPdf'])
        ->middleware('throttle:exports')
        ->name('quotations.export.pdf');
    Route::post('/quotations/{quotation}/invoice', [InvoiceController::class, 'storeFromQuotation'])->name('quotations.invoice.store');

    // Dimensionnement rapide 4 étapes (commercial terrain)
    Route::get('/quick-sizing', [QuickSizingController::class, 'create'])->name('quick-sizing.create');
    Route::post('/quick-sizing/preview', [QuickSizingController::class, 'preview'])
        ->middleware('throttle:60,1')
        ->name('quick-sizing.preview');
    Route::post('/quick-sizing', [QuickSizingController::class, 'store'])->name('quick-sizing.store');

    // Factures & encaissements (acomptes, Mobile Money, espèces, virement)
    Route::get('/invoices', [InvoiceController::class, 'index'])->name('invoices.index');
    Route::get('/invoices/{invoice}', [InvoiceController::class, 'show'])->name('invoices.show');
    Route::post('/invoices/{invoice}/payments', [InvoiceController::class, 'storePayment'])->name('invoices.payments.store');
    Route::delete('/invoices/{invoice}/payments/{payment}', [InvoiceController::class, 'destroyPayment'])->name('invoices.payments.destroy');
    Route::post('/invoices/{invoice}/cancel', [InvoiceController::class, 'cancel'])->name('invoices.cancel');
    Route::get('/invoices/{invoice}/export/pdf', [InvoiceController::class, 'exportPdf'])
        ->middleware('throttle:exports')
        ->name('invoices.export.pdf');

    // Livre des normes
    Route::get('/standards', [StandardsController::class, 'index'])->name('standards.index');
    Route::get('/standards/pdf', [StandardsController::class, 'pdf'])
        ->middleware('throttle:exports')
        ->name('standards.pdf');

    // Reports PDF
    Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
    Route::post('/reports/generate', [ReportController::class, 'generate'])
        ->middleware('throttle:exports')
        ->name('reports.generate');
    Route::get('/reports/{report}/download', [ReportController::class, 'download'])->name('reports.download');

    // Administration
    Route::prefix('/admin')->name('admin.')->group(function (): void {
        Route::get('/', [AdminController::class, 'index'])->name('index');
        Route::put('/organization', [AdminController::class, 'updateOrganization'])->name('organization.update');
        Route::post('/users', [AdminController::class, 'storeUser'])->name('users.store');
        Route::patch('/users/{user}', [AdminController::class, 'updateUser'])->name('users.update');
        Route::post('/exchange-rates', [AdminController::class, 'storeExchangeRate'])->name('exchange-rates.store');
        Route::post('/norm-profiles', [AdminController::class, 'storeNormProfile'])->name('norm-profiles.store');
        Route::post('/backups', [AdminController::class, 'createBackup'])
            ->middleware('throttle:backups')
            ->name('backups.store');
        Route::get('/backups/{backup}/download', [AdminController::class, 'downloadBackup'])->name('backups.download');
    });
});
