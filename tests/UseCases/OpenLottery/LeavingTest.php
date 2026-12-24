<?php

use App\Models\OpenLottery;
use App\Services\OpenLotteryService;
use App\Services\Queue\Workers;

/**
 * Someone who joined an open lottery takes themselves out, while it is open: they leave the
 * list, their browser forgets them, and they may join again.
 */

beforeEach(function () {
    variant('sorteo');
    Workers::mark();
    [$this->lottery] = app(OpenLotteryService::class)->create(['name' => 'August', 'items_name' => 'Rooms', 'items' => ['Attic', 'Cellar']]);
    [$this->ana, $this->key] = app(OpenLotteryService::class)->join($this->lottery, 'Ana');
    $this->leave = fn (?string $key) => ($key ? $this->withCookie("open_me_{$this->lottery->slug}", $key) : $this)
        ->delete(route('open.leave', $this->lottery));
});

it('takes them off the list, and their browser forgets them', function () {
    ($this->leave)($this->key)->assertRedirect()->assertCookieExpired("open_me_{$this->lottery->slug}");

    expect($this->ana->fresh()->removed_at)->not->toBeNull()
        ->and(OpenLottery::sole()->participants()->whereNull('removed_at')->exists())->toBeFalse();
});

it('is only for someone taking part', function () {
    expect(($this->leave)(null))->toBeDenied()
        ->and(($this->leave)('not-their-key'))->toBeDenied();

    expect($this->ana->fresh()->removed_at)->toBeNull();
});

it('lets them join again', function () {
    ($this->leave)($this->key);
    $this->defaultCookies = [];

    $this->post(route('open.join', $this->lottery), ['name' => 'Ana'])->assertSessionHasNoErrors();
});
