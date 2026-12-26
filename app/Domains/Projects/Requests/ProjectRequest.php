<?php

declare(strict_types=1);

namespace App\Domains\Projects\Requests;

use App\Domains\Administration\Models\NormProfile;
use App\Domains\Projects\Models\Client;
use App\Domains\Projects\Models\Project;
use App\Domains\Projects\Support\SiteSolar;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $user = $this->user();
        $orgId = $user?->organization_id;

        return [
            'client_id' => [
                'required',
                'integer',
                Rule::exists(Client::class, 'id')->where(function ($query) use ($orgId, $user): void {
                    if ($user && ! $user->isSuperAdmin()) {
                        $query->where('organization_id', $orgId);
                    }
                    $query->whereNull('deleted_at');
                }),
            ],
            'norm_profile_id' => [
                'nullable',
                'integer',
                Rule::exists(NormProfile::class, 'id')->where(function ($query) use ($orgId): void {
                    $query->where(function ($q) use ($orgId): void {
                        $q->whereNull('organization_id');
                        if ($orgId) {
                            $q->orWhere('organization_id', $orgId);
                        }
                    });
                }),
            ],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:3000'],
            'status' => ['required', Rule::in(['draft', 'in_study', 'quoted', 'approved', 'archived'])],
            'activity' => ['sometimes', 'required', Rule::in(Project::ACTIVITIES)],
            'visibility' => ['nullable', Rule::in(['organization', 'private', 'shared'])],
            'country' => ['required', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:120'],
            'address' => ['nullable', 'string', 'max:1000'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'altitude_m' => ['nullable', 'numeric', 'between:-500,6000'],
            'site_hsp_annual' => ['nullable', 'numeric', 'between:0.5,10.0'],
            ...SiteSolar::monthlyRules('site_hsp_monthly_json'),
            'site_temp_min_c' => ['nullable', 'numeric', 'between:-50,50'],
            'site_temp_max_c' => ['nullable', 'numeric', 'between:-20,70', 'gte:site_temp_min_c'],
            'solar_data_source' => ['nullable', 'required_with:site_hsp_annual', 'string', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'solar_data_source.required_with' => 'La source des données solaires (ex. PVGIS, NASA POWER, station météo) est obligatoire lorsque la HSP est renseignée.',
            'site_temp_max_c.gte' => 'La température maximale du site doit être supérieure ou égale à la température minimale.',
        ];
    }
}
