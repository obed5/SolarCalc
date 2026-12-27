<?php

declare(strict_types=1);

namespace App\Domains\ElectricalCalculations\Controllers;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\SolarSizing\Services\StudyRunnerService;
use App\Engine\Electrical\StandaloneElectricalEngine;
use App\Engine\Solar\ChargeControllerSizingEngine;
use App\Engine\Solar\DTO\ChargeControllerInput;
use App\Engine\Standards\StandardsLibrary;
use App\Engine\Support\EngineResult;
use App\Engine\Support\NormProfileData;
use App\Engine\Support\UnitConverter;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Independent engineering calculators accessible directly without creating a project.
 */
class StandaloneCalculatorController extends Controller
{
    public function __construct(
        private readonly StandaloneElectricalEngine $electricalEngine,
        private readonly ChargeControllerSizingEngine $chargeControllerEngine,
        private readonly StudyRunnerService $runner,
    ) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        $normProfiles = NormProfile::visibleToOrganization($user->organization_id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get([
                'id',
                'code',
                'name',
                'country_code',
                'edition_version',
                'standard_reference',
                'applicability_scope',
                'limits_notes',
                'nominal_voltage_mono_v',
                'nominal_voltage_tri_v',
                'frequency_hz',
                'max_vdrop_dc_pct',
                'max_vdrop_ac_lighting_pct',
                'max_vdrop_ac_other_pct',
            ]);

        return Inertia::render('Calculators/Index', [
            'normProfiles' => $normProfiles,
            'defaultNormProfileId' => $user->organization?->default_norm_profile_id ?? $normProfiles->first()?->id,
            'supportedUnits' => UnitConverter::supportedUnits(),
        ]);
    }

    public function run(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'calculator' => [
                'required',
                Rule::in([
                    'dc',
                    'ac_1p',
                    'ac_3p',
                    'lighting',
                    'sockets',
                    'specialized_circuit',
                    'panel_board',
                    'earthing_rcd',
                    'surge_protection',
                    'charge_controller',
                    'unit_convert',
                ]),
            ],
            'norm_profile_id' => ['nullable', 'integer'],
            'params' => ['required', 'array'],
        ]);

        $orgId = $request->user()->organization_id;
        $profile = ! empty($validated['norm_profile_id'])
            ? NormProfile::visibleToOrganization($orgId)->find($validated['norm_profile_id'])
            : NormProfile::visibleToOrganization($orgId)->where('is_system', true)->first();

        $norm = $this->runner->toNormProfileData($profile);
        $params = $validated['params'];

        if ($validated['calculator'] === 'unit_convert') {
            $value = (float) ($params['value'] ?? 0);
            $from = (string) ($params['from_unit'] ?? 'W');
            $to = (string) ($params['to_unit'] ?? 'kW');
            try {
                $converted = UnitConverter::convert($value, $from, $to);

                return response()->json([
                    'status' => 'valid',
                    'outputs' => ['value' => $value, 'from_unit' => $from, 'to_unit' => $to, 'converted' => $converted],
                    'errors' => [],
                    'warnings' => [],
                    'assumptions' => [],
                    'missing_data' => [],
                    'formulas' => [],
                ]);
            } catch (\InvalidArgumentException $e) {
                return response()->json([
                    'status' => 'invalid',
                    'outputs' => [],
                    'errors' => [['code' => 'UNIT_CONVERT_ERROR', 'severity' => 'error', 'message' => $e->getMessage()]],
                    'warnings' => [],
                    'assumptions' => [],
                    'missing_data' => [],
                    'formulas' => [],
                ], 422);
            }
        }

        if ($validated['calculator'] === 'charge_controller') {
            $result = $this->chargeControllerEngine->calculate(new ChargeControllerInput(
                controllerType: (string) ($params['controller_type'] ?? 'MPPT'),
                batteryBusVoltageV: (float) ($params['battery_bus_voltage_v'] ?? 48),
                panelPowerWp: isset($params['panel_power_wp']) && $params['panel_power_wp'] !== '' ? (float) $params['panel_power_wp'] : null,
                panelVocV: isset($params['panel_voc_v']) && $params['panel_voc_v'] !== '' ? (float) $params['panel_voc_v'] : null,
                panelVmppV: isset($params['panel_vmpp_v']) && $params['panel_vmpp_v'] !== '' ? (float) $params['panel_vmpp_v'] : null,
                panelIscA: isset($params['panel_isc_a']) && $params['panel_isc_a'] !== '' ? (float) $params['panel_isc_a'] : null,
                panelImppA: isset($params['panel_impp_a']) && $params['panel_impp_a'] !== '' ? (float) $params['panel_impp_a'] : null,
                panelTempCoeffVocPctPerC: isset($params['panel_temp_coeff_voc_pct']) && $params['panel_temp_coeff_voc_pct'] !== '' ? (float) $params['panel_temp_coeff_voc_pct'] : null,
                panelsPerString: max(1, (int) ($params['panels_per_string'] ?? 2)),
                parallelStrings: max(1, (int) ($params['parallel_strings'] ?? 2)),
                siteTempMinC: isset($params['site_temp_min_c']) && $params['site_temp_min_c'] !== '' ? (float) $params['site_temp_min_c'] : null,
                siteTempMaxC: isset($params['site_temp_max_c']) && $params['site_temp_max_c'] !== '' ? (float) $params['site_temp_max_c'] : null,
                controllerMaxInputVoltageV: isset($params['controller_max_input_v']) && $params['controller_max_input_v'] !== '' ? (float) $params['controller_max_input_v'] : null,
                controllerMaxChargeCurrentA: isset($params['controller_max_charge_a']) && $params['controller_max_charge_a'] !== '' ? (float) $params['controller_max_charge_a'] : null,
                controllerMaxPvPowerW: isset($params['controller_max_pv_w']) && $params['controller_max_pv_w'] !== '' ? (float) $params['controller_max_pv_w'] : null,
                controllerBatteryVoltageV: isset($params['controller_battery_v']) && $params['controller_battery_v'] !== '' ? (float) $params['controller_battery_v'] : null,
            ), $norm);

            return $this->respond($result, $norm);
        }

        $result = match ($validated['calculator']) {
            'dc' => $this->electricalEngine->calculateDc($params, $norm),
            'ac_1p' => $this->electricalEngine->calculateAcSinglePhase($params, $norm),
            'ac_3p' => $this->electricalEngine->calculateAcThreePhase($params, $norm),
            default => $this->electricalEngine->calculateInstallation($validated['calculator'], $params, $norm),
        };

        return $this->respond($result, $norm);
    }

    private function respond(EngineResult $result, NormProfileData $norm): JsonResponse
    {
        return response()->json([...$result->toArray(), 'standards' => StandardsLibrary::forModule($result->moduleType, $norm->code)]);
    }
}
