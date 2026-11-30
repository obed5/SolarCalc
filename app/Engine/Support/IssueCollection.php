<?php

declare(strict_types=1);

namespace App\Engine\Support;

final class IssueCollection
{
    /** @var array<int, Issue> */
    private array $items = [];

    /** @param array<string, mixed> $context */
    public function addError(string $code, string $message, array $context = []): void
    {
        $this->items[] = new Issue($code, Issue::SEVERITY_ERROR, $message, $context);
    }

    /** @param array<string, mixed> $context */
    public function addWarning(string $code, string $message, array $context = []): void
    {
        $this->items[] = new Issue($code, Issue::SEVERITY_WARNING, $message, $context);
    }

    /** @param array<string, mixed> $context */
    public function addAssumption(string $code, string $message, array $context = []): void
    {
        $this->items[] = new Issue($code, Issue::SEVERITY_ASSUMPTION, $message, $context);
    }

    /** @param array<string, mixed> $context */
    public function addMissingData(string $code, string $message, array $context = []): void
    {
        $this->items[] = new Issue($code, Issue::SEVERITY_MISSING_DATA, $message, $context);
    }

    /** @return array<int, array<string, mixed>> */
    public function errors(): array
    {
        return $this->filterBySeverity(Issue::SEVERITY_ERROR);
    }

    /** @return array<int, array<string, mixed>> */
    public function warnings(): array
    {
        return $this->filterBySeverity(Issue::SEVERITY_WARNING);
    }

    /** @return array<int, array<string, mixed>> */
    public function assumptions(): array
    {
        return $this->filterBySeverity(Issue::SEVERITY_ASSUMPTION);
    }

    /** @return array<int, array<string, mixed>> */
    public function missingData(): array
    {
        return $this->filterBySeverity(Issue::SEVERITY_MISSING_DATA);
    }

    public function hasErrors(): bool
    {
        return count($this->errors()) > 0;
    }

    public function hasMissingData(): bool
    {
        return count($this->missingData()) > 0;
    }

    public function hasWarnings(): bool
    {
        return count($this->warnings()) > 0;
    }

    public function resolveStatus(bool $hasBlockingMissing = false): string
    {
        if ($hasBlockingMissing) {
            return 'incomplete';
        }
        if ($this->hasErrors()) {
            return 'invalid';
        }
        if ($this->hasWarnings() || $this->hasMissingData()) {
            return 'valid_with_warnings';
        }

        return 'valid';
    }

    /** @return array<int, array<string, mixed>> */
    private function filterBySeverity(string $severity): array
    {
        return array_values(array_map(
            static fn (Issue $issue): array => $issue->toArray(),
            array_filter($this->items, static fn (Issue $issue): bool => $issue->severity === $severity)
        ));
    }
}
