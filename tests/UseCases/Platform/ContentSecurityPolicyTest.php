<?php

use App\Http\Middleware\ContentSecurityPolicy;

/**
 * What a page may load and run, reported by browsers and not yet enforced: the app's own
 * scripts and the one inline script by its nonce, and the websocket server of live updates.
 */

function policyOf($response): array
{
    return collect(explode('; ', (string) $response->headers->get(ContentSecurityPolicy::HEADER)))
        ->mapWithKeys(fn (string $directive) => [strtok($directive, ' ') => array_slice(explode(' ', $directive), 1)])
        ->all();
}

it('reports what a page would block, blocking nothing', function () {
    $response = $this->get(route('home'))->assertOk();

    expect($response->headers->has('Content-Security-Policy'))->toBeFalse()
        ->and(policyOf($response))->toHaveKeys(['default-src', 'script-src', 'connect-src', 'object-src', 'frame-ancestors'])
        ->and(policyOf($response)['object-src'])->toBe(["'none'"]);
});

it('lets the page\'s inline script run by a nonce new on each page', function () {
    $nonceOf = function () {
        $response = $this->get(route('home'));
        $nonce = collect(policyOf($response)['script-src'])->first(fn ($source) => str_starts_with($source, "'nonce-"));

        expect($nonce)->not->toBeNull()
            ->and($response->getContent())->toContain('<script nonce="' . substr($nonce, 7, -1) . '">');

        return $nonce;
    };

    expect($nonceOf())->not->toBe($nonceOf());
});

it('lets pages reach the websocket server where browsers find it', function () {
    config([
        'broadcasting.default'                    => 'reverb',
        'broadcasting.connections.reverb.key'     => 'key',
        'broadcasting.connections.reverb.browser' => ['host' => 'ws.example.org', 'port' => 443, 'scheme' => 'https'],
    ]);

    expect(policyOf($this->get(route('home')))['connect-src'])->toBe(["'self'", 'wss://ws.example.org:443']);
});
