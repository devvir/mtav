<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Support\Variant;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * A deployment is used only once it has an owner, its first superadmin. With no account at
 * all, APP_OWNER (name:email:password hash) creates the owner; without them the site stays closed,
 * showing only that it is under construction (its public documents stay readable: the
 * privacy page, the manual, the app's manifest). Once anyone exists, this costs nothing:
 * the answer is kept.
 */
class RequireOwner
{
    private const KNOWN = 'mtav.has-owner';

    /** Readable even before there is an owner */
    private const PUBLIC = ['privacy', 'manual', 'manifest'];

    /** Known in this process (the cache keeps it for the others) */
    public static bool $owned = false;

    public function handle(Request $request, Closure $next): Response
    {
        // A variant with no accounts has no owner to wait for. Known, the answer is kept in the
        // browser's session too (read with every request anyway): its next requests ask nothing
        if (! Variant::has('accounts') || self::$owned || $request->session()->get(self::KNOWN) || $request->routeIs(...self::PUBLIC)) {
            return $next($request);
        }

        if (Cache::get(self::KNOWN)) {
            $request->session()->put(self::KNOWN, true);

            return $next($request);
        }

        if (! User::query()->exists() && ! $this->createOwner()) {
            return Inertia::render('UnderConstruction')->toResponse($request)
                ->setStatusCode(Response::HTTP_SERVICE_UNAVAILABLE);
        }

        self::$owned = true;
        Cache::forever(self::KNOWN, true);
        $request->session()->put(self::KNOWN, true);

        return $next($request);
    }

    /** The owner from the deployment's settings; whether there is one now */
    private function createOwner(): bool
    {
        ['email' => $email, 'password' => $password] = config('app.owner');
        if (! $email || ! $password) {
            return false;
        }

        try {
            (new User())->forceFill([
                'email'    => strtolower($email),
                'password' => $password,
                // "Diego Barreiro": the first word is the first name, the rest the last name
                'firstname'         => Str::before(config('app.owner.name') ?: 'Owner', ' '),
                'lastname'          => Str::contains((string) config('app.owner.name'), ' ') ? Str::after(config('app.owner.name'), ' ') : null,
                'email_verified_at' => now(),
                'is_superadmin'     => true,
                'is_owner'          => true,
            ])->save();
        } catch (UniqueConstraintViolationException) {
            // Another request created it meanwhile
        }

        return true;
    }
}
