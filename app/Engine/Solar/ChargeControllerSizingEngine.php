<?php

declare(strict_types=1);

namespace App\Engine\Solar;

use App\Engine\Solar\DTO\ChargeControllerInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;
use App\Engine\Support\NormProfileData;

/**
 * Pure sizing and compatibility engine for Solar Charge Controllers (MPPT and PWM).
 */
final class ChargeControllerSizingEngine
{
    public function calculate(ChargeControllerInput $input, NormProfileData $norm): EngineResult
    {
        $issues = new IssueCollection();
        $blocking = false;

        $type = strtoupper(trim($input->controllerType));
        if (! in_array($type, ['MPPT', 'PWM'], true)) {
            $issues->addError('INVALID_CONTROLLER_TYPE', "Type de régulateur invalide ({$input->controllerType}) : utiliser MPPT ou PWM.");
            $blocking = true;
        }
        if ($input->batteryBusVoltageV <= 0) {
            $issues->addError('INVALID_BUS_VOLTAGE', 'La tension nominale du parc batteries doit être strictement positive.');
            $blocking = true;
        }
        if ($input->panelsPerString < 1 || $input->parallelStrings < 1) {
            $issues->addError('INVALID_ARRAY_TOPOLOGY', 'Le nombre de panneaux en série et de chaînes en parallèle doit être >= 1.');
            $blocking = true;
        }
        if ($input->panelPowerWp === null || $input->panelPowerWp <= 0) {
            $issues->addMissingData('MISSING_PANEL_POWER', 'Puissance crête du panneau PV manquante.');
            $blocking = true;
        }
        if ($input->panelVocV === null || $input->panelVocV <= 0) {
            $issues->addMissingData('MISSING_PANEL_VOC', 'Tension circuit ouvert Voc du panneau manquante.');
            $blocking = true;
        }
        if ($input->panelIscA === null || $input->panelIscA <= 0) {
            $issues->addMissingData('MISSING_PANEL_ISC', 'Courant de court-circuit Isc du panneau manquant.');
            $blocking = true;
        }

        if ($blocking) {
            return new EngineResult(
                moduleType: 'charge_controller',
                status: $issues->resolveStatus(hasBlockingMissing: true),
                inputs: (array) $input,
                units: $this->units(),
                outputs: [],
                summaryMetrics: [],
                assumptions: $issues->assumptions(),
                missingData: $issues->missingData(),
                warnings: $issues->warnings(),
                errors: $issues->errors(),
                formulas: $this->formulas($type),
            );
        }

        $tMin = $input->siteTempMinC ?? $norm->defaultMinTempC;
        if ($input->siteTempMinC === null) {
            $issues->addMissingData('MISSING_SITE_TMIN', "Température minimale non renseignée ; valeur du profil normatif ({$tMin} °C) utilisée.");
        }
        $tMax = $input->siteTempMaxC ?? $norm->defaultMaxTempC;
        if ($input->siteTempMaxC === null) {
            $issues->addMissingData('MISSING_SITE_TMAX', "Température maximale non renseignée ; valeur du profil normatif ({$tMax} °C) utilisée.");
        }

        $betaVoc = $input->panelTempCoeffVocPctPerC;
        if ($betaVoc === null) {
            $betaVoc = -0.30;
            $issues->addMissingData('MISSING_BETA_VOC', 'Coefficient thermique β_Voc absent : hypothèse conservatrice -0,30 %/°C utilisée.');
        }
        $betaVmpp = $input->panelTempCoeffVmppPctPerC ?? $betaVoc;

        $tCellMax = ($input->panelNoctC !== null && $input->panelNoctC > 20.0)
            ? $tMax + (($input->panelNoctC - 20.0) / 800.0) * 1000.0
            : $tMax + 30.0;

        $totalPanels = $input->panelsPerString * $input->parallelStrings;
        $totalPvPowerWp = $totalPanels * $input->panelPowerWp;

        // Full-precision voltage & current calculations
        $vocColdPanel = $input->panelVocV * (1.0 + ($betaVoc / 100.0) * ($tMin - 25.0));
        $vocColdString = $vocColdPanel * $input->panelsPerString;

        $vmppStcString = $input->panelVmppV !== null ? $input->panelVmppV * $input->panelsPerString : null;
        $vmppHotString = $input->panelVmppV !== null
            ? $input->panelVmppV * (1.0 + ($betaVmpp / 100.0) * ($tCellMax - 25.0)) * $input->panelsPerString
            : null;

        $iscArrayA = $input->panelIscA * $input->parallelStrings;
        $iscDesignA = $iscArrayA * $input->safetyFactor;
        $eta = max(0.50, min(0.995, $input->controllerEfficiencyPct / 100.0));

        $pwmMismatchLossPct = null;
        if ($type === 'MPPT') {
            $requiredChargeCurrentA = (($totalPvPowerWp * $eta) / $input->batteryBusVoltageV) * $input->safetyFactor;
            $issues->addAssumption(
                'MPPT_SIZING_BASIS',
                sprintf('Dimensionnement MPPT avec rendement %.1f%% et facteur de sécurité %.2f sur bus batterie %.1f V.', $input->controllerEfficiencyPct, $input->safetyFactor, $input->batteryBusVoltageV)
            );

            if ($vmppHotString !== null && $vmppHotString <= $input->batteryBusVoltageV + 5.0) {
                $issues->addError(
                    'MPPT_VMPP_TOO_LOW_FOR_BUS',
                    sprintf('Tension Vmpp à chaud (%.1f V) insuffisante pour charger un bus %.1f V (marge minimale +5 V requise pour régulateur abaisseur MPPT).', $vmppHotString, $input->batteryBusVoltageV)
                );
            }
        } else {
            $requiredChargeCurrentA = $iscDesignA;
            $issues->addAssumption(
                'PWM_SIZING_BASIS',
                sprintf('Dimensionnement PWM basé sur Isc total × %.2f = %.1f A (IEC 62548).', $input->safetyFactor, $requiredChargeCurrentA)
            );

            if ($vmppStcString !== null && $vmppStcString > 0) {
                $effectiveTransferRatio = min(1.0, ($input->batteryBusVoltageV * 1.05) / $vmppStcString);
                $pwmMismatchLossPct = max(0.0, (1.0 - $effectiveTransferRatio) * 100.0);

                if ($vmppStcString > $input->batteryBusVoltageV * 1.6) {
                    $issues->addWarning(
                        'PWM_SEVERE_MISMATCH',
                        sprintf('Forte désadaptation PWM : Vmpp string (%.1f V) très supérieur au bus batterie (%.1f V) → perte estimée %.1f%%. Un régulateur MPPT est fortement recommandé.', $vmppStcString, $input->batteryBusVoltageV, $pwmMismatchLossPct)
                    );
                } elseif ($vmppStcString < $input->batteryBusVoltageV + 2.0) {
                    $issues->addError(
                        'PWM_VOLTAGE_TOO_LOW',
                        sprintf('Tension Vmpp string (%.1f V) trop basse pour charger une batterie %.1f V en PWM.', $vmppStcString, $input->batteryBusVoltageV)
                    );
                }
            }
        }

        // Standard recommended controller rating
        $standardRatingsA = [10, 15, 20, 30, 40, 50, 60, 70, 80, 100, 120, 150, 200, 250];
        $recommendedMinRatingA = null;
        foreach ($standardRatingsA as $r) {
            if ($r >= $requiredChargeCurrentA) {
                $recommendedMinRatingA = $r;
                break;
            }
        }

        // Evaluate selected catalog controller if provided
        $controllersRequired = null;
        $voltageMarginPct = null;
        if ($input->controllerMaxInputVoltageV !== null && $input->controllerMaxInputVoltageV > 0) {
            $voltageMarginPct = (($input->controllerMaxInputVoltageV - $vocColdString) / $input->controllerMaxInputVoltageV) * 100.0;
            if ($vocColdString > $input->controllerMaxInputVoltageV) {
                $maxNs = (int) floor($input->controllerMaxInputVoltageV / $vocColdPanel);
                $issues->addError(
                    'CONTROLLER_VOC_EXCEEDED',
                    sprintf('SURTENSION CRITIQUE RÉGULATEUR : Voc à froid (%.1f V) > tension d\'entrée max (%.1f V). Maximum %d panneau(x) en série.', $vocColdString, $input->controllerMaxInputVoltageV, $maxNs)
                );
            } elseif ($voltageMarginPct < 5.0) {
                $issues->addWarning(
                    'CONTROLLER_VOC_TIGHT_MARGIN',
                    sprintf('Marge de tension d\'entrée régulateur faible (%.1f%%).', $voltageMarginPct)
                );
            }
        }

        if ($type === 'MPPT' && $vmppHotString !== null && $input->controllerMpptMinV !== null && $vmppHotString < $input->controllerMpptMinV) {
            $issues->addError(
                'CONTROLLER_MPPT_MIN_VIOLATION',
                sprintf('Vmpp à chaud (%.1f V) inférieure à la borne basse MPPT du régulateur (%.1f V).', $vmppHotString, $input->controllerMpptMinV)
            );
        }
        if ($type === 'MPPT' && $vmppStcString !== null && $input->controllerMpptMaxV !== null && $vmppStcString > $input->controllerMpptMaxV) {
            $issues->addWarning(
                'CONTROLLER_MPPT_MAX_WARNING',
                sprintf('Vmpp string (%.1f V) supérieure à la borne haute MPPT (%.1f V).', $vmppStcString, $input->controllerMpptMaxV)
            );
        }

        if ($input->controllerBatteryVoltageV !== null && abs($input->controllerBatteryVoltageV - $input->batteryBusVoltageV) > 2.0) {
            $issues->addError(
                'CONTROLLER_BATTERY_VOLTAGE_MISMATCH',
                sprintf('Tension batterie du régulateur (%.1f V) incompatible avec le parc batteries (%.1f V).', $input->controllerBatteryVoltageV, $input->batteryBusVoltageV)
            );
        }

        if ($input->controllerMaxChargeCurrentA !== null && $input->controllerMaxChargeCurrentA > 0) {
            $byCurrent = (int) ceil($requiredChargeCurrentA / $input->controllerMaxChargeCurrentA);
            $byPower = ($input->controllerMaxPvPowerW !== null && $input->controllerMaxPvPowerW > 0)
                ? (int) ceil($totalPvPowerWp / $input->controllerMaxPvPowerW)
                : 1;
            $controllersRequired = max(1, $byCurrent, $byPower);

            if ($controllersRequired > 1) {
                $issues->addWarning(
                    'MULTIPLE_CONTROLLERS_REQUIRED',
                    sprintf('Un seul régulateur ne suffit pas : prévoir %d régulateurs %s en parallèle (courant requis %.1f A vs %.1f A unitaire).', $controllersRequired, $type, $requiredChargeCurrentA, $input->controllerMaxChargeCurrentA)
                );
            }
        }

        if ($input->parallelStrings >= $norm->pvStringFuseMinParallel) {
            $issues->addWarning(
                'CONTROLLER_STRING_FUSES',
                sprintf('IEC 62548 : %d chaînes en parallèle → fusibles gPV obligatoires par chaîne en amont du régulateur.', $input->parallelStrings)
            );
        }

        $outputs = [
            'controller_type' => $type,
            'total_panels' => $totalPanels,
            'total_pv_wp' => round($totalPvPowerWp, 1),
            'total_pv_kwp' => round($totalPvPowerWp / 1000.0, 3),
            'battery_bus_voltage_v' => $input->batteryBusVoltageV,
            'voc_cold_string_v' => round($vocColdString, 2),
            'vmpp_hot_string_v' => $vmppHotString !== null ? round($vmppHotString, 2) : null,
            'isc_array_a' => round($iscArrayA, 2),
            'isc_design_a' => round($iscDesignA, 2),
            'required_charge_current_a' => round($requiredChargeCurrentA, 2),
            'recommended_min_rating_a' => $recommendedMinRatingA,
            'controllers_required' => $controllersRequired ?? 1,
            'voltage_margin_pct' => $voltageMarginPct !== null ? round($voltageMarginPct, 1) : null,
            'pwm_mismatch_loss_pct' => $pwmMismatchLossPct !== null ? round($pwmMismatchLossPct, 1) : null,
            'is_compatible' => ! $issues->hasErrors(),
        ];

        return new EngineResult(
            moduleType: 'charge_controller',
            status: $issues->resolveStatus(),
            inputs: [
                'controller_type' => $type,
                'battery_bus_voltage_v' => $input->batteryBusVoltageV,
                'panels_per_string' => $input->panelsPerString,
                'parallel_strings' => $input->parallelStrings,
                'site_temp_min_c' => $tMin,
                'site_temp_max_c' => $tMax,
                'safety_factor' => $input->safetyFactor,
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: [
                'controller_type' => $type,
                'required_charge_current_a' => $outputs['required_charge_current_a'],
                'voc_cold_string_v' => $outputs['voc_cold_string_v'],
                'controllers_required' => $outputs['controllers_required'],
                'is_compatible' => $outputs['is_compatible'],
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: $this->formulas($type),
        );
    }

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'voc_cold_string_v' => 'V',
            'vmpp_hot_string_v' => 'V',
            'required_charge_current_a' => 'A',
            'isc_design_a' => 'A',
            'total_pv_kwp' => 'kWc',
        ];
    }

    /** @return array<int, array<string, string>> */
    private function formulas(string $type): array
    {
        return [
            [
                'code' => 'CTRL_VOC_COLD',
                'name' => 'Tension à vide à froid (string PV)',
                'expression' => 'Voc_froid = Ns × Voc_STC × [1 + (β_Voc / 100) × (T_min − 25)] ≤ V_in_max',
                'variables' => 'Ns (panneaux série), Voc_STC [V], β_Voc [%/°C], T_min [°C]',
                'validity_conditions' => 'Modèle linéaire IEC 62548 autour de 25 °C STC.',
                'limits' => 'La température ambiante minimale du site doit correspondre au record froid local.',
                'standard_ref' => 'IEC 62548-1',
            ],
            [
                'code' => $type === 'PWM' ? 'CTRL_PWM_CURRENT' : 'CTRL_MPPT_CURRENT',
                'name' => $type === 'PWM' ? 'Courant de dimensionnement PWM' : 'Courant de charge nominal MPPT',
                'expression' => $type === 'PWM'
                    ? 'I_req_PWM = Np × Isc_STC × k_sec'
                    : 'I_req_MPPT = (P_PV × η_reg / U_bat) × k_sec',
                'variables' => 'P_PV [Wc], η_reg [-], U_bat [V], Isc [A], k_sec = 1,25',
                'validity_conditions' => $type === 'PWM'
                    ? 'Tension panneau adaptée à la tension batterie (12/24/48 V).'
                    : 'Régulateur abaisseur (buck) : Vmpp_chaud > U_bat + 5 V.',
                'limits' => 'Ne modélise pas le déclassement thermique interne du boîtier régulateur au-delà de 40 °C.',
                'standard_ref' => 'IEC 62548-1',
            ],
        ];
    }
}
