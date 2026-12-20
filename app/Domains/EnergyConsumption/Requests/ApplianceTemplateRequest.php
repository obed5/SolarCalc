<?php

declare(strict_types=1);

namespace App\Domains\EnergyConsumption\Requests;

use App\Domains\EnergyConsumption\Models\ApplianceTemplate;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ApplianceTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'category' => ['required', Rule::in(ApplianceTemplate::CATEGORIES)],
            'load_type' => ['required', Rule::in(['AC', 'DC'])],
            'rated_power_w' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'power_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'startup_factor' => ['required', 'numeric', 'gte:1', 'lte:12'],
            'daily_hours' => ['required', 'numeric', 'gt:0', 'lte:24'],
            'utilization_factor' => ['required', 'numeric', 'gt:0', 'lte:1'],
            'period' => ['required', Rule::in(['day', 'night', 'all'])],
            'priority' => ['required', Rule::in(['critical', 'normal', 'deferrable'])],
            'notes' => ['nullable', 'string', 'max:500'],
            'is_active' => ['boolean'],
        ];
    }
}
