<?php

declare(strict_types=1);

namespace App\Engine\Support;

final readonly class Issue
{
    public const SEVERITY_ERROR = 'error';
    public const SEVERITY_WARNING = 'warning';
    public const SEVERITY_ASSUMPTION = 'assumption';
    public const SEVERITY_MISSING_DATA = 'missing_data';

    /**
     * @param  array<string, mixed>  $context
     */
    public function __construct(
        public string $code,
        public string $severity,
        public string $message,
        public array $context = [],
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'code' => $this->code,
            'severity' => $this->severity,
            'message' => $this->message,
            'context' => $this->context,
        ];
    }
}
