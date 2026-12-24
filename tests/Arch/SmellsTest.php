<?php

it('does not use debugging functions')
    ->expect(['dd', 'dump', 'ray'])
    ->not->toBeUsed();

it('keeps models free of HTTP concerns')
    ->expect('App\Models')
    ->not->toUse(['Illuminate\Http\Request', 'Inertia\Inertia']);

it('keeps the lottery solvers free of models')
    ->expect('App\Services\Lottery\Solvers')
    ->not->toUse('App\Models');

/**
 * Rules live in services, where every way in meets them; a controller only turns what a
 * framework or a remote service answered into a form error.
 */
it('keeps business rules out of controllers')
    ->expect('App\Http\Controllers')
    ->not->toUse('Illuminate\Validation\ValidationException')
    ->ignoring([
        // The password broker's answers, said on the form
        'App\Http\Controllers\Auth\NewPasswordController',
        'App\Http\Controllers\Auth\PasswordResetLinkController',
        // A picture nothing can open, said on the form
        'App\Http\Controllers\Settings\AvatarController',
        // GitHub refusing or not answering, said on the form
        'App\Http\Controllers\Platform\DeploymentController',
        // A refused first-admin invitation, said on its field
        'App\Http\Controllers\ProjectController',
        // An account taking the address meanwhile, said on the form
        'App\Http\Controllers\SupportInvitationController',
    ]);
