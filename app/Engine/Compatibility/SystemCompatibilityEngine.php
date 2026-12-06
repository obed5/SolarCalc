<?php

declare(strict_types=1);

namespace App\Engine\Compatibility;

use App\Engine\Compatibility\DTO\CompatibilityInput;
use App\Engine\Support\EngineResult;
use App\Engine\Support\IssueCollection;
use App\Engine\Support\NormProfileData;

final class SystemCompatibilityEngine
{
    public function evaluate(CompatibilityInput $input, NormProfileData $norm): EngineResult
    {
        $issues = new IssueCollection();
        $blocking = false;

        $requiredChecks = [
            ['val' => $input->panelVocV, 'code' => 'MISSING_PANEL_VOC', 'msg' => 'Tension circuit ouvert Voc du panneau manquante.'],
            ['val' => $input->panelVmppV, 'code' => 'MISSING_PANEL_VMPP', 'msg' => 'Tension Vmpp du panneau manquante.'],
            ['val' => $input->panelIscA, 'code' => 'MISSING_PANEL_ISC', 'msg' => 'Courant de court-circuit Isc du panneau manquant.'],
            ['val' => $input->panelImppA, 'code' => 'MISSING_PANEL_IMPP', 'msg' => 'Courant Impp du panneau manquant.'],
            ['val' => $input->inverterMaxDcVoltageV, 'code' => 'MISSING_INV_VDC_MAX', 'msg' => 'Tension DC maximale (Vdc max) de l\'onduleur manquante.'],
            ['val' => $input->inverterMpptMinV, 'code' => 'MISSING_INV_MPPT_MIN', 'msg' => 'Tension minimale MPPT de l\'onduleur manquante.'],
            ['val' => $input->inverterMpptMaxV, 'code' => 'MISSING_INV_MPPT_MAX', 'msg' => 'Tension maximale MPPT de l\'onduleur manquante.'],
        ];

        foreach ($requiredChecks as $check) {
            if ($check['val'] === null || $check['val'] <= 0) {
                $issues->addMissingData($check['code'], $check['msg']);
                $blocking = true;
            }
        }

        if ($input->panelsPerString < 1 || $input->stringsPerMppt < 1 || $input->usedMpptCount < 1) {
            $issues->addError('INVALID_TOPOLOGY', 'La topologie strings (panneaux/string, strings/MPPT, MPPT utilisés) doit être strictement positive.');
            $blocking = true;
        }

        if ($blocking) {
            return new EngineResult(
                moduleType: 'compatibility',
                status: $issues->resolveStatus(hasBlockingMissing: true),
                inputs: (array) $input,
                units: $this->units(),
                outputs: [],
                summaryMetrics: [],
                assumptions: $issues->assumptions(),
                missingData: $issues->missingData(),
                warnings: $issues->warnings(),
                errors: $issues->errors(),
            );
        }

        // Temperatures
        $tMin = $input->siteTempMinC;
        if ($tMin === null) {
            $tMin = $norm->defaultMinTempC;
            $issues->addMissingData('MISSING_SITE_TMIN', "Température minimale du site non renseignée ; valeur par défaut du profil normatif ({$tMin} °C) utilisée à titre indicatif.");
        }

        $tMax = $input->siteTempMaxC;
        if ($tMax === null) {
            $tMax = $norm->defaultMaxTempC;
            $issues->addMissingData('MISSING_SITE_TMAX', "Température maximale du site non renseignée ; valeur par défaut du profil normatif ({$tMax} °C) utilisée à titre indicatif.");
        }

        $betaVoc = $input->panelTempCoeffVocPctPerC;
        if ($betaVoc === null) {
            $betaVoc = -0.30;
            $issues->addMissingData('MISSING_BETA_VOC', 'Coefficient thermique β_Voc absent de la fiche panneau ; hypothèse conservatrice -0,30 %/°C appliquée.');
        }

        $betaVmpp = $input->panelTempCoeffVmppPctPerC;
        if ($betaVmpp === null) {
            $betaVmpp = $betaVoc;
            $issues->addAssumption('BETA_VMPP_FALLBACK', sprintf('Coefficient thermique β_Vmpp absent ; aligné sur β_Voc (%.2f %%/°C).', $betaVmpp));
        }

        if ($input->panelNoctC !== null && $input->panelNoctC > 20.0) {
            $tCellMax = $tMax + (($input->panelNoctC - 20.0) / 800.0) * 1000.0;
        } else {
            $tCellMax = $tMax + 30.0;
            $issues->addAssumption('TCELL_MAX_DELTA_30', sprintf('NOCT non renseigné : température cellule max estimée à T_max + 30 °C = %.1f °C.', $tCellMax));
        }

        // Single panel adjusted voltages
        $vocColdPanel = $input->panelVocV * (1.0 + ($betaVoc / 100.0) * ($tMin - 25.0));
        $vmppHotPanel = $input->panelVmppV * (1.0 + ($betaVmpp / 100.0) * ($tCellMax - 25.0));
        $vmppColdPanel = $input->panelVmppV * (1.0 + ($betaVmpp / 100.0) * ($tMin - 25.0));

        // String voltages
        $vocColdString = $vocColdPanel * $input->panelsPerString;
        $vmppHotString = $vmppHotPanel * $input->panelsPerString;
        $vmppColdString = $vmppColdPanel * $input->panelsPerString;

        // Recommended Ns bounds
        $maxPanelsPerString = (int) floor($input->inverterMaxDcVoltageV / $vocColdPanel);
        $minPanelsPerString = (int) ceil($input->inverterMpptMinV / max(1.0, $vmppHotPanel));

        // 1. Cold Voc safety check (CRITICAL)
        if ($vocColdString > $input->inverterMaxDcVoltageV) {
            $issues->addError(
                'VOC_COLD_EXCEEDS_MAX_DC',
                sprintf(
                    'SURTENSION DC CRITIQUE : Voc à froid (%.1f V à %.1f °C) dépasse la tension maximale admissible de l\'onduleur (%.1f V). Maximum autorisé : %d panneaux en série.',
                    $vocColdString,
                    $tMin,
                    $input->inverterMaxDcVoltageV,
                    $maxPanelsPerString
                ),
                ['voc_cold_v' => round($vocColdString, 2), 'max_dc_v' => $input->inverterMaxDcVoltageV, 'max_ns' => $maxPanelsPerString]
            );
        } elseif ($vocColdString > $input->inverterMaxDcVoltageV * 0.95) {
            $issues->addWarning(
                'VOC_COLD_LOW_MARGIN',
                sprintf('Marge de sécurité Voc à froid inférieure à 5%% (%.1f V vs %.1f V max).', $vocColdString, $input->inverterMaxDcVoltageV)
            );
        }

        // 2. Hot Vmpp check
        if ($vmppHotString < $input->inverterMpptMinV) {
            $issues->addError(
                'VMPP_HOT_BELOW_MPPT_MIN',
                sprintf(
                    'Tension Vmpp à chaud (%.1f V à Tcell %.1f °C) inférieure à la borne basse MPPT (%.1f V). Minimum recommandé : %d panneaux en série.',
                    $vmppHotString,
                    $tCellMax,
                    $input->inverterMpptMinV,
                    $minPanelsPerString
                )
            );
        }

        // 3. Cold Vmpp vs MPPT max
        if ($vmppColdString > $input->inverterMpptMaxV) {
            $issues->addWarning(
                'VMPP_COLD_ABOVE_MPPT_MAX',
                sprintf('Tension Vmpp à froid (%.1f V) supérieure à la borne haute MPPT (%.1f V) : rendement MPPT dégradé par temps froid.', $vmppColdString, $input->inverterMpptMaxV)
            );
        }

        // 4. MPPT tracker count
        if ($input->inverterMpptTrackers !== null && $input->usedMpptCount > $input->inverterMpptTrackers) {
            $issues->addError(
                'MPPT_TRACKER_COUNT_EXCEEDED',
                "Nombre de trackers MPPT utilisés ({$input->usedMpptCount}) supérieur aux trackers disponibles ({$input->inverterMpptTrackers})."
            );
        }

        // 5. Currents per MPPT
        $imppPerMppt = $input->panelImppA * $input->stringsPerMppt;
        $iscPerMppt = $input->panelIscA * $input->stringsPerMppt;
        $iscDesignPerMppt = $iscPerMppt * $norm->pvIscSafetyFactor;

        if ($input->inverterMpptMaxCurrentA !== null && $imppPerMppt > $input->inverterMpptMaxCurrentA) {
            $issues->addWarning(
                'MPPT_IMPP_EXCEEDED',
                sprintf('Courant Impp par MPPT (%.1f A) supérieur au courant utile MPPT (%.1f A) : écrêtage probable en fort ensoleillement.', $imppPerMppt, $input->inverterMpptMaxCurrentA)
            );
        }
        if ($input->inverterMpptMaxIscA !== null && $iscDesignPerMppt > $input->inverterMpptMaxIscA) {
            $issues->addError(
                'MPPT_ISC_EXCEEDED',
                sprintf('Courant de court-circuit majoré (%.1f A, facteur %.2f IEC 62548) dépasse Isc max MPPT (%.1f A).', $iscDesignPerMppt, $norm->pvIscSafetyFactor, $input->inverterMpptMaxIscA)
            );
        }

        // 6. String fuse requirement (IEC 62548)
        $stringFuseRequired = $input->stringsPerMppt >= $norm->pvStringFuseMinParallel;
        $recommendedFuseRangeA = null;
        if ($stringFuseRequired) {
            $minFuse = round(1.5 * $input->panelIscA, 1);
            $maxFuse = $input->panelMaxSeriesFuseA !== null
                ? min($input->panelMaxSeriesFuseA, round(2.4 * $input->panelIscA, 1))
                : round(2.4 * $input->panelIscA, 1);
            $recommendedFuseRangeA = [$minFuse, $maxFuse];
            $issues->addWarning(
                'STRING_FUSES_REQUIRED',
                sprintf('IEC 62548 : %d strings en parallèle par MPPT — fusibles gPV obligatoires par string (plage %.1f A à %.1f A).', $input->stringsPerMppt, $minFuse, $maxFuse)
            );
        }

        // 7. Total PV power, DC/AC ratio & Inverter AC power checks
        $totalPanels = $input->panelsPerString * $input->stringsPerMppt * $input->usedMpptCount;
        $totalPvWp = ($input->panelWp ?? 0.0) * $totalPanels;
        $dcAcRatio = ($input->inverterRatedAcW !== null && $input->inverterRatedAcW > 0)
            ? $totalPvWp / $input->inverterRatedAcW
            : null;

        if ($input->inverterMaxPvPowerW !== null && $totalPvWp > $input->inverterMaxPvPowerW) {
            $issues->addError(
                'INVERTER_MAX_PV_POWER_EXCEEDED',
                sprintf('Puissance PV totale (%.2f kWc) supérieure à la puissance PV maximale admissible de l\'onduleur (%.2f kWc).', $totalPvWp / 1000.0, $input->inverterMaxPvPowerW / 1000.0)
            );
        }
        if ($dcAcRatio !== null && ($dcAcRatio < $norm->dcAcRatioMin || $dcAcRatio > $norm->dcAcRatioMax)) {
            $issues->addWarning(
                'DC_AC_RATIO_OUT_OF_BOUNDS',
                sprintf('Ratio DC/AC = %.2f hors plage recommandée [%.2f - %.2f].', $dcAcRatio, $norm->dcAcRatioMin, $norm->dcAcRatioMax)
            );
        }
        if ($input->buildingPhaseType && $input->inverterPhaseType && $input->buildingPhaseType !== $input->inverterPhaseType) {
            $issues->addError(
                'PHASE_TYPE_MISMATCH',
                "Incompatibilité de phase : bâtiment en {$input->buildingPhaseType} mais onduleur en {$input->inverterPhaseType}."
            );
        }
        if ($input->buildingDemandPowerW !== null && $input->inverterRatedAcW !== null && $input->buildingDemandPowerW > $input->inverterRatedAcW) {
            $issues->addError(
                'INVERTER_CONTINUOUS_POWER_INSUFFICIENT',
                sprintf('Puissance appelée du bâtiment (%.0f W) supérieure à la puissance continue de l\'onduleur (%.0f W).', $input->buildingDemandPowerW, $input->inverterRatedAcW)
            );
        }
        if ($input->buildingPeakPowerW !== null && $input->inverterSurgeW !== null && $input->buildingPeakPowerW > $input->inverterSurgeW) {
            $issues->addError(
                'INVERTER_SURGE_POWER_INSUFFICIENT',
                sprintf('Puissance de pointe au démarrage (%.0f W) supérieure à la puissance crête de l\'onduleur (%.0f W).', $input->buildingPeakPowerW, $input->inverterSurgeW)
            );
        }

        // 8. Battery / Inverter / BMS compatibility
        if ($input->batteryBusVoltageV !== null && $input->inverterBatteryVoltageV !== null) {
            if (abs($input->batteryBusVoltageV - $input->inverterBatteryVoltageV) > 2.0) {
                $issues->addError(
                    'BATTERY_INVERTER_VOLTAGE_MISMATCH',
                    sprintf('Tension batterie (%.1f V) incompatible avec le port batterie de l\'onduleur (%.1f V).', $input->batteryBusVoltageV, $input->inverterBatteryVoltageV)
                );
            }
        }
        if ($input->batteryBmsMaxChargeA !== null && $input->inverterMaxChargeCurrentA !== null && $input->inverterMaxChargeCurrentA > $input->batteryBmsMaxChargeA) {
            $issues->addWarning(
                'INVERTER_CHARGE_EXCEEDS_BMS',
                sprintf('Courant max de charge de l\'onduleur (%.1f A) supérieur à la limite BMS du parc (%.1f A) : paramétrer le plafond de charge dans l\'onduleur.', $input->inverterMaxChargeCurrentA, $input->batteryBmsMaxChargeA)
            );
        }
        if ($input->batteryBmsMaxDischargeA !== null && $input->inverterMaxDischargeCurrentA !== null && $input->inverterMaxDischargeCurrentA > $input->batteryBmsMaxDischargeA) {
            $issues->addError(
                'INVERTER_DISCHARGE_EXCEEDS_BMS',
                sprintf('Courant de décharge maximal appelé par l\'onduleur (%.1f A) supérieur à la capacité continue du BMS batterie (%.1f A).', $input->inverterMaxDischargeCurrentA, $input->batteryBmsMaxDischargeA)
            );
        }

        $outputs = [
            'total_panels' => $totalPanels,
            'total_pv_kwp' => round($totalPvWp / 1000.0, 3),
            't_min_c' => $tMin,
            't_max_c' => $tMax,
            't_cell_max_c' => round($tCellMax, 1),
            'voc_cold_panel_v' => round($vocColdPanel, 2),
            'voc_cold_string_v' => round($vocColdString, 2),
            'vmpp_hot_string_v' => round($vmppHotString, 2),
            'vmpp_cold_string_v' => round($vmppColdString, 2),
            'recommended_ns_min' => $minPanelsPerString,
            'recommended_ns_max' => $maxPanelsPerString,
            'impp_per_mppt_a' => round($imppPerMppt, 2),
            'isc_per_mppt_a' => round($iscPerMppt, 2),
            'isc_design_per_mppt_a' => round($iscDesignPerMppt, 2),
            'dc_ac_ratio' => $dcAcRatio !== null ? round($dcAcRatio, 3) : null,
            'string_fuse_required' => $stringFuseRequired,
            'recommended_fuse_range_a' => $recommendedFuseRangeA,
            'is_compatible' => ! $issues->hasErrors(),
        ];

        return new EngineResult(
            moduleType: 'compatibility',
            status: $issues->resolveStatus(),
            inputs: [
                'panels_per_string' => $input->panelsPerString,
                'strings_per_mppt' => $input->stringsPerMppt,
                'used_mppt_count' => $input->usedMpptCount,
                'site_temp_min_c' => $tMin,
                'site_temp_max_c' => $tMax,
                'inverter_max_dc_v' => $input->inverterMaxDcVoltageV,
                'inverter_mppt_window_v' => [$input->inverterMpptMinV, $input->inverterMpptMaxV],
            ],
            units: $this->units(),
            outputs: $outputs,
            summaryMetrics: [
                'is_compatible' => $outputs['is_compatible'],
                'voc_cold_string_v' => $outputs['voc_cold_string_v'],
                'vmpp_hot_string_v' => $outputs['vmpp_hot_string_v'],
                'dc_ac_ratio' => $outputs['dc_ac_ratio'],
                'errors_count' => count($issues->errors()),
                'warnings_count' => count($issues->warnings()),
            ],
            assumptions: $issues->assumptions(),
            missingData: $issues->missingData(),
            warnings: $issues->warnings(),
            errors: $issues->errors(),
            formulas: [
                [
                    'code' => 'IEC_62548_VOC_COLD',
                    'name' => 'Tension à vide à froid (sécurité surtension DC)',
                    'expression' => 'Voc_froid = Ns × Voc_STC × [1 + (β_Voc / 100) × (T_min − 25)] ≤ Vdc_max_onduleur',
                    'variables' => 'Ns, Voc_STC [V], β_Voc [%/°C], T_min [°C]',
                    'validity_conditions' => 'Température minimale record du site.',
                    'limits' => 'Tout dépassement entraîne la destruction de l\'étage d\'entrée DC de l\'onduleur.',
                    'standard_ref' => 'IEC 62548-1',
                ],
                [
                    'code' => 'IEC_62548_VMPP_HOT',
                    'name' => 'Tension Vmpp à chaud (plage MPPT)',
                    'expression' => 'Vmpp_chaud = Ns × Vmpp_STC × [1 + (β_Vmpp / 100) × (T_cell_max − 25)] ≥ V_MPPT_min',
                    'variables' => 'T_cell_max = T_max + ((NOCT − 20)/800) × 1000 [°C]',
                    'validity_conditions' => 'Irradiance 1 000 W/m² en plein soleil.',
                    'limits' => 'Ventilation arrière réduite (intégration toiture) augmente T_cell_max.',
                    'standard_ref' => 'IEC 62548-1',
                ],
            ],
        );
    }

    /** @return array<string, string> */
    private function units(): array
    {
        return [
            'voc_cold_string_v' => 'V',
            'vmpp_hot_string_v' => 'V',
            'vmpp_cold_string_v' => 'V',
            'impp_per_mppt_a' => 'A',
            'isc_design_per_mppt_a' => 'A',
            'total_pv_kwp' => 'kWc',
        ];
    }
}
