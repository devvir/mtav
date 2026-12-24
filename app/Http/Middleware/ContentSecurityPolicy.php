<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

/**
 * What a page may load and run: its own scripts (and the one inline script, by its nonce),
 * styles, pictures and files from the app itself, the websocket server for live updates. Only
 * reported for now (browsers say what they would have blocked, in their console), blocking
 * nothing, until pages show no report.
 */
class ContentSecurityPolicy
{
    public const HEADER = 'Content-Security-Policy-Report-Only';

    public function handle(Request $request, Closure $next): Response
    {
        Vite::useCspNonce();

        $response = $next($request);
        $response->headers->set(self::HEADER, $this->policy((string) Vite::cspNonce()));

        return $response;
    }

    private function policy(string $nonce): string
    {
        // The dev server, while a developer runs it: the app's scripts and styles come from there
        $hot = is_file(Vite::hotFile()) ? trim((string) file_get_contents(Vite::hotFile())) : null;
        $own = array_filter(["'self'", $hot]);

        $directives = [
            'default-src' => ["'self'"],
            'script-src'  => [...$own, "'nonce-{$nonce}'"],
            // Mantine sets styles inline, on elements and in style tags it adds
            'style-src'   => [...$own, "'unsafe-inline'"],
            'img-src'     => [...$own, 'data:', 'blob:'],
            'font-src'    => [...$own, 'data:'],
            'media-src'   => ["'self'", 'blob:'],
            'connect-src' => array_filter(["'self'", $this->websocket(), $hot, $hot ? preg_replace('/^http/', 'ws', $hot) : null]),
            // PDFs show in a frame of their own
            'frame-src'       => ["'self'"],
            'frame-ancestors' => ["'self'"],
            'object-src'      => ["'none'"],
            'base-uri'        => ["'self'"],
        ];

        return collect($directives)->map(fn (array $sources, string $name) => $name . ' ' . implode(' ', $sources))->implode('; ');
    }

    /** Where browsers reach the websocket server (null: no live updates) */
    private function websocket(): ?string
    {
        $reverb = config('broadcasting.connections.reverb');

        if (config('broadcasting.default') !== 'reverb' || ! $reverb['key'] || ! $reverb['browser']['host']) {
            return null;
        }

        ['host' => $host, 'port' => $port, 'scheme' => $scheme] = $reverb['browser'];

        return ($scheme === 'https' ? 'wss' : 'ws') . "://{$host}:{$port}";
    }
}
