<?php

declare(strict_types=1);

namespace App\Domains\EquipmentCatalog\Requests;

use App\Domains\EquipmentCatalog\Models\EquipmentItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class EquipmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        // Un article sans aucune caractéristique (ex. rail DIN) n'envoie pas specs_json en multipart.
        if (! $this->has('specs_json')) {
            $this->merge(['specs_json' => []]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $category = (string) $this->input('category');
        $existing = $this->route('equipment');

        return self::rulesFor(
            $category,
            $existing instanceof EquipmentItem && $existing->category === $category ? ($existing->specs_json ?? []) : null,
        );
    }

    /**
     * Règles communes au formulaire et à l'import Excel.
     *
     * @param  array<string, mixed>|null  $known  caractéristiques déjà enregistrées ; null pour un nouvel article
     * @return array<string, mixed>
     */
    public static function rulesFor(string $category, ?array $known): array
    {

        $base = [
            'category' => ['required', Rule::in(EquipmentItem::CATEGORIES)],
            'manufacturer' => ['required', 'string', 'max:120'],
            'model' => ['required', 'string', 'max:160'],
            'sku' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'datasheet_reference' => ['required', 'string', 'max:255'],
            'datasheet_url' => ['nullable', 'url:http,https', 'max:500'],
            'datasheet_file' => ['nullable', 'file', 'mimes:pdf', 'max:10240'],
            'source_name' => ['required', 'string', 'max:255'],
            'is_active' => ['boolean'],
            'unit_price_usd' => ['nullable', 'numeric', 'min:0'],
            'unit_label' => ['required', 'string', 'max:40'],
            'specs_json' => ['present', 'array'],
            // Garde toutes les caractéristiques saisies, y compris celles sans règle propre (garantie, dimensions…).
            'specs_json.*' => ['nullable'],
        ];

        $categoryRules = match ($category) {
            'pv_panel' => [
                'specs_json.power_wp' => ['required', 'numeric', 'gt:0'],
                'specs_json.voc_v' => ['required', 'numeric', 'gt:0'],
                'specs_json.vmpp_v' => ['required', 'numeric', 'gt:0'],
                'specs_json.isc_a' => ['required', 'numeric', 'gt:0'],
                'specs_json.impp_a' => ['required', 'numeric', 'gt:0'],
                'specs_json.temp_coeff_voc_pct' => ['nullable', 'numeric', 'between:-1.5,0'],
                'specs_json.temp_coeff_vmpp_pct' => ['nullable', 'numeric', 'between:-1.5,0'],
                'specs_json.noct_c' => ['nullable', 'numeric', 'between:25,65'],
                'specs_json.area_m2' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.weight_kg' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.max_series_fuse_a' => ['nullable', 'numeric', 'gt:0'],
            ],
            'battery' => [
                'specs_json.chemistry' => ['required', 'string', 'max:40'],
                'specs_json.nominal_voltage_v' => ['required', 'numeric', 'gt:0'],
                'specs_json.capacity_ah' => ['required', 'numeric', 'gt:0'],
                'specs_json.energy_kwh' => ['required', 'numeric', 'gt:0'],
                'specs_json.max_dod_pct' => ['required', 'numeric', 'between:10,100'],
                'specs_json.efficiency_pct' => ['required', 'numeric', 'between:50,100'],
                'specs_json.max_charge_current_a' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.max_discharge_current_a' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.bms_protocol' => ['nullable', 'string', 'max:100'],
            ],
            'inverter' => [
                'specs_json.rated_power_w' => ['required', 'numeric', 'gt:0'],
                'specs_json.surge_power_w' => ['required', 'numeric', 'gt:0'],
                'specs_json.phase_type' => ['required', Rule::in(['single_phase', 'three_phase'])],
                'specs_json.inverter_type' => ['required', Rule::in(['hybrid', 'off_grid', 'on_grid'])],
                'specs_json.max_pv_power_w' => ['required', 'numeric', 'gt:0'],
                'specs_json.max_dc_voltage_v' => ['required', 'numeric', 'gt:0'],
                'specs_json.mppt_min_v' => ['required', 'numeric', 'gt:0'],
                'specs_json.mppt_max_v' => ['required', 'numeric', 'gt:specs_json.mppt_min_v'],
                'specs_json.mppt_max_current_a' => ['required', 'numeric', 'gt:0'],
                'specs_json.mppt_max_isc_a' => ['required', 'numeric', 'gt:0'],
                'specs_json.mppt_trackers' => ['required', 'integer', 'min:1', 'max:20'],
                'specs_json.battery_voltage_v' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.max_charge_current_a' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.max_discharge_current_a' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.efficiency_pct' => ['nullable', 'numeric', 'between:70,99.5'],
            ],
            'mppt_controller' => [
                'specs_json.controller_type' => ['nullable', Rule::in(['MPPT', 'PWM'])],
                'specs_json.max_dc_voltage_v' => ['required', 'numeric', 'gt:0'],
                'specs_json.max_charge_current_a' => ['required', 'numeric', 'gt:0'],
                'specs_json.max_pv_power_w' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.battery_voltage_v' => ['nullable', 'numeric', 'gt:0'],
                'specs_json.efficiency_pct' => ['nullable', 'numeric', 'between:60,99.5'],
            ],
            // Courants faibles : rien d'obligatoire, l'étude signale elle-même ce qui manque.
            'camera' => self::optionalNumbers(['resolution_mp', 'consumption_w', 'video_bitrate_mbps', 'lens_mm', 'ir_range_m']),
            'video_recorder' => self::optionalNumbers(['video_channels', 'max_bandwidth_mbps', 'disk_bays', 'max_disk_tb', 'consumption_w']),
            'storage_disk' => self::optionalNumbers(['disk_capacity_tb']),
            'network' => self::optionalNumbers(['ports', 'poe_ports', 'poe_budget_w', 'consumption_w']),
            'access_control', 'intrusion_alarm', 'intercom', 'fire_detection' => self::optionalNumbers([
                'supply_voltage_v', 'standby_current_ma', 'alarm_current_ma', 'panel_capacity',
            ]),
            'telephony' => self::optionalNumbers(['extensions', 'phone_lines', 'consumption_w']),
            'tv_distribution' => self::optionalNumbers(['tv_outputs', 'gain_db', 'loss_db', 'consumption_w']),
            default => [],
        };

        // Mise à jour d'un article importé incomplet : une caractéristique que la fiche ne publiait pas
        // peut rester vide (prix, libellé… restent modifiables), mais une valeur connue ne peut pas être effacée.
        if ($known !== null) {
            foreach ($categoryRules as $field => $rules) {
                $key = substr($field, strlen('specs_json.'));
                if (! array_key_exists($key, $known) && in_array('required', $rules, true)) {
                    $categoryRules[$field] = ['nullable', ...array_values(array_diff($rules, ['required']))];
                }
            }
        }

        return [...$base, ...$categoryRules];
    }

    /**
     * @param  array<int, string>  $keys
     * @return array<string, array<int, string>>
     */
    private static function optionalNumbers(array $keys): array
    {
        return array_fill_keys(array_map(fn (string $k): string => "specs_json.{$k}", $keys), ['nullable', 'numeric', 'min:0']);
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'datasheet_reference.required' => 'La référence de la fiche technique fabricant est obligatoire (règle de traçabilité).',
            'source_name.required' => 'La source des caractéristiques techniques est obligatoire.',
        ];
    }
}
