<?php

namespace App\Services\Lottery\Exceptions;

use RuntimeException;

/**
 * A lottery operation that could not proceed. getUserMessage() is what people see;
 * the exception message is for logs.
 */
class LotteryExecutionException extends RuntimeException
{
    protected string $userMessageKey = 'lottery.execution_failed';

    protected array $userMessageParams = [];

    public static function withUserMessage(string $key, array $params = [], string $message = ''): self
    {
        return (new self($message ?: $key))->saying($key, $params);
    }

    /** What people are told: a translation key and its values */
    protected function saying(string $key, array $params = []): static
    {
        $this->userMessageKey = $key;
        $this->userMessageParams = $params;

        return $this;
    }

    public function getUserMessageKey(): string
    {
        return $this->userMessageKey;
    }

    public function getUserMessageParams(): array
    {
        return $this->userMessageParams;
    }

    public function getUserMessage(): string
    {
        return __($this->userMessageKey, $this->userMessageParams);
    }
}
