<?php

declare(strict_types=1);

namespace App\Domains\Buildings\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BuildingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $project = $this->route('project');
        $building = $this->route('building');

        return [
            'code' => [
                'nullable',
                'string',
                'max:40',
                Rule::unique('buildings', 'code')
                    ->where('project_id', $project?->id)
                    ->ignore($building?->id),
            ],
            'name' => ['required', 'string', 'max:255'],
            'usage_type' => ['required', Rule::in(['residential', 'commercial', 'industrial', 'healthcare', 'agricultural', 'other'])],
            'system_type' => ['required', Rule::in(['off_grid', 'hybrid', 'on_grid', 'backup'])],
            'phase_type' => ['required', Rule::in(['single_phase', 'three_phase'])],
            'nominal_voltage_v' => ['required', 'numeric', 'between:12,1000'],
            'frequency_hz' => ['required', Rule::in([50, 60])],
            'earthing_system' => ['required', Rule::in(['TT', 'TN-S', 'TN-C-S', 'IT'])],
            'roof_area_m2' => ['nullable', 'numeric', 'min:1', 'max:1000000'],
            'roof_azimuth_deg' => ['nullable', 'numeric', 'between:-180,360'],
            'roof_tilt_deg' => ['nullable', 'numeric', 'between:0,90'],
            'shading_loss_pct' => ['nullable', 'numeric', 'between:0,90'],
            'notes' => ['nullable', 'string', 'max:3000'],
        ];
    }
}
