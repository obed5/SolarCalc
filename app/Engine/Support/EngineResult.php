<?php

declare(strict_types=1);

namespace App\Engine\Support;

final readonly class EngineResult
{
    /**
     * @param  array<string, mixed>  $inputs
     * @param  array<string, string>  $units
     * @param  array<string, mixed>  $outputs
     * @param  array<string, mixed>  $summaryMetrics
     * @param  array<int, array<string, mixed>>  $assumptions
     * @param  array<int, array<string, mixed>>  $missingData
     * @param  array<int, array<string, mixed>>  $warnings
     * @param  array<int, array<string, mixed>>  $errors
     */
    public function __construct(
        public string $moduleType,
        public string $status,
        public array $inputs,
        public array $units,
        public array $outputs,
        public array $summaryMetrics,
        public array $assumptions,
        public array $missingData,
        public array $warnings,
        public array $errors,
        public string $engineVersion = EngineVersion::CURRENT,
        public string $disclaimer = EngineVersion::REGULATORY_DISCLAIMER,
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'module_type' => $this->moduleType,
            'engine_version' => $this->engineVersion,
            'status' => $this->status,
            'inputs' => $this->inputs,
            'units' => $this->units,
            'outputs' => $this->outputs,
            'summary_metrics' => $this->summaryMetrics,
            'assumptions' => $this->assumptions,
            'missing_data' => $this->missingData,
            'warnings' => $this->warnings,
            'errors' => $this->errors,
            'disclaimer' => $this->disclaimer,
        ];
    }
}
