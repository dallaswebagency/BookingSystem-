<?php

declare(strict_types=1);

namespace CleanBook\Engine\Pricing;

final class QuoteError extends \InvalidArgumentException
{
    public function __construct(public readonly string $errorCode, ?string $message = null)
    {
        parent::__construct($message ?? $errorCode);
    }
}
