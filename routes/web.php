<?php

use App\Http\Controllers\AccountChatController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\ConfirmablePasswordController;
use App\Http\Controllers\Auth\EmailVerificationController;
use App\Http\Controllers\Auth\GoogleController;
use App\Http\Controllers\Auth\NewPasswordController;
use App\Http\Controllers\Auth\PasswordResetLinkController;
use App\Http\Controllers\Auth\RegisteredUserController;
use App\Http\Controllers\DirectoryController;
use App\Http\Controllers\DocumentationController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\InvitationController;
use App\Http\Controllers\LanguageController;
use App\Http\Controllers\Manage;
use App\Http\Controllers\ManifestController;
use App\Http\Controllers\Member;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OpenLotteryController;
use App\Http\Controllers\Platform;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\PushSubscriptionController;
use App\Http\Controllers\Settings\AvatarController;
use App\Http\Controllers\Settings\PasswordController;
use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\SupportInvitationController;
use App\Http\Middleware\EnsureFeature;
use App\Http\Middleware\EnsureSuperadmin;
use App\Http\Middleware\ResolveProject;
use Illuminate\Support\Facades\Route;

/**
 * The routes (see documentation/technical/architecture.md):
 *  - a project's pages, /projects/{project}/…          the same for everyone
 *  - admin tools, /projects/{project}/manage/…         what admins do on them, and the
 *    few pages only admins have
 *  - the platform console, /admin/…                    superadmins only
 *
 * Each belongs to a module, the part of the app it is (`module:…`): a variant without that
 * module does not have the route. Only what every variant has goes without one (tests/Arch/VariantsTest.php).
 */

Route::get('ping', fn () => 'pong');

/** Installing the app on a device */
Route::get('manifest.webmanifest', ManifestController::class)->name('manifest');

/**
 * Accounts
 */
Route::middleware(['module:accounts', 'guest'])->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:10,1');
    Route::post('login/demo', [AuthenticatedSessionController::class, 'demo'])->middleware('throttle:30,1')->name('login.demo');

    Route::get('register', [RegisteredUserController::class, 'create'])->name('register');
    Route::post('register', [RegisteredUserController::class, 'store'])->middleware('throttle:5,10');

    Route::get('forgot-password', [PasswordResetLinkController::class, 'create'])->name('password.request');
    Route::post('forgot-password', [PasswordResetLinkController::class, 'store'])
        ->middleware('throttle:3,5')
        ->name('password.email');

    Route::get('auth/google', [GoogleController::class, 'redirect'])->name('google.redirect');
    Route::get('auth/google/callback', [GoogleController::class, 'callback'])
        ->middleware('throttle:10,1')
        ->name('google.callback');
});

/** The landing page for guests; everyone else goes on to their projects */
Route::get('/', HomeController::class)->name('home');
/** For anyone, as documents of their own: the guides (the member's, to share and to read before joining; the admins' and the superadmins'), the questions, and privacy */
Route::middleware('module:manual')->controller(DocumentationController::class)->group(function () {
    Route::get('manual/faq', 'questions')->name('manual.faq');
    Route::get('manual/admins/faq', 'questions')->defaults('role', 'admins')->name('manual.admins.faq');
    Route::get('manual/{role?}', 'manual')->where('role', 'admins|superadmins')->name('manual');
});
Route::get('privacy', [DocumentationController::class, 'privacy'])->name('privacy');

/** The language picked, before signing in too (it then becomes the account's) */
Route::put('language', LanguageController::class)->middleware('throttle:20,1')->name('language');

/** Invitation links work for guests and signed-in people alike */
Route::middleware('module:accounts')->group(function () {
    Route::get('invitations/{token}', [InvitationController::class, 'show'])->name('invitation.show');
    Route::post('invitations/{token}', [InvitationController::class, 'accept'])
        ->middleware('throttle:10,1')
        ->name('invitation.accept');

    /** The link to a support account: an address with no account becomes a superadmin */
    Route::get('support-invitations/{token}', [SupportInvitationController::class, 'show'])->name('support-invitation.show');
    Route::post('support-invitations/{token}', [SupportInvitationController::class, 'accept'])
        ->middleware('throttle:10,1')
        ->name('support-invitation.accept');

    /** The emailed link works signed in too (a password asked for from the profile) */
    Route::get('reset-password/{token}', [NewPasswordController::class, 'create'])->name('password.reset');
    Route::post('reset-password', [NewPasswordController::class, 'store'])
        ->middleware('throttle:6,1')
        ->name('password.store');
});

Route::middleware(['module:accounts', 'auth'])->group(function () {
    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');

    Route::get('verify-email', [EmailVerificationController::class, 'notice'])->name('verification.notice');
    Route::post('verify-email', [EmailVerificationController::class, 'resend'])
        ->middleware('throttle:3,10')
        ->name('verification.send');
    Route::get('verify-email/{id}/{hash}', [EmailVerificationController::class, 'verify'])
        ->middleware(['signed', 'throttle:6,1'])
        ->name('verification.verify');

    Route::get('confirm-password', [ConfirmablePasswordController::class, 'create'])->name('password.confirm');
    Route::post('confirm-password', [ConfirmablePasswordController::class, 'store'])->middleware('throttle:6,1');

    Route::get('documentation/faq', [DocumentationController::class, 'faq'])->name('documentation.faq');
    Route::get('documentation/guide', [DocumentationController::class, 'guide'])->name('documentation.guide');
});

Route::middleware(['module:accounts', 'auth', 'verified'])->group(function () {
    /** Settings */
    Route::redirect('settings', '/settings/profile');
    Route::get('settings/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('settings/profile', [ProfileController::class, 'update'])
        ->middleware('throttle:20,1')
        ->name('profile.update');
    Route::delete('settings/profile', [ProfileController::class, 'destroy'])
        ->middleware('throttle:10,1')
        ->name('profile.destroy');
    Route::post('settings/avatar', [AvatarController::class, 'update'])
        ->middleware('throttle:10,1')
        ->name('avatar.update');
    Route::put('settings/password', [PasswordController::class, 'update'])
        ->middleware('throttle:10,1')
        ->name('password.update');
    Route::post('settings/password/link', [PasswordController::class, 'link'])
        ->middleware('throttle:3,5')
        ->name('password.link');

    /** The chat outside any project: someone's own conversation with the Assistant */
    Route::prefix('chat')->name('account.chat.')->controller(AccountChatController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('panel', 'panel')->name('panel');
        Route::post('welcomed', 'welcomed')->name('welcomed');
        Route::put('{conversation}/pin', 'pin')->name('pin');
        Route::post('{conversation}/messages', 'send')->middleware('throttle:120,1')->name('send');
        Route::put('messages/{message}', 'updateMessage')->middleware('throttle:120,1')->name('messages.update');
        Route::delete('messages/{message}', 'destroyMessage')->name('messages.destroy');
        Route::post('messages/{message}/report', 'report')->middleware('throttle:10,1')->name('report');
    });

    /** Notifications */
    Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::post('notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.readAll');
    Route::post('notifications/{notification}/read', [NotificationController::class, 'read'])->name('notifications.read');
    Route::delete('notifications/{notification}/read', [NotificationController::class, 'unread'])->name('notifications.unread');

    /** Notifications on this device, even with the app closed */
    Route::post('push-subscriptions', [PushSubscriptionController::class, 'store'])
        ->middleware('throttle:20,1')
        ->name('push.subscribe');
    Route::delete('push-subscriptions', [PushSubscriptionController::class, 'destroy'])->name('push.unsubscribe');

    Route::middleware('module:projects')->group(function () {
        /** The projects listed for anyone to find, and joining them */
        Route::get('directory', [DirectoryController::class, 'index'])->name('directory.index');
        Route::post('directory/{project}/join', [DirectoryController::class, 'join'])->name('directory.join');
        // Each request tells the project's admins: a few a minute are plenty
        Route::post('directory/{project}/request', [DirectoryController::class, 'ask'])
            ->middleware('throttle:10,1')
            ->name('directory.ask');
        Route::delete('directory/{project}/request', [DirectoryController::class, 'withdraw'])
            ->middleware('throttle:10,1')
            ->name('directory.withdraw');

        /** One's projects; starting one */
        Route::get('projects', [ProjectController::class, 'index'])->name('projects.index');
        Route::get('projects/create', [ProjectController::class, 'create'])->name('projects.create');
        // Each new project tells the platform's team: a few a minute are plenty
        Route::post('projects', [ProjectController::class, 'store'])->middleware('throttle:5,1')->name('projects.store');
        Route::post('my-invitations/{invitation}', [InvitationController::class, 'respond'])->name('invitations.respond');

        /**
         * The member app
         */
        Route::prefix('projects/{project}')
            ->middleware(['throttle:project', ResolveProject::class])
            ->scopeBindings()
            ->group(function () {
                Route::get('/', Member\DashboardController::class)->name('projects.show');

                Route::get('people', [Member\PeopleController::class, 'index'])->name('people.index');
                Route::get('people/{member}', [Member\PeopleController::class, 'show'])->name('people.show');
                Route::delete('membership', [Member\PeopleController::class, 'leave'])->name('membership.leave');
                Route::delete('membership/role', [Member\PeopleController::class, 'renounce'])->name('membership.renounce');

                Route::get('families', [Member\FamilyController::class, 'index'])->name('families.index');
                Route::get('family/new', [Member\FamilyController::class, 'create'])->name('family.create');
                Route::post('families', [Member\FamilyController::class, 'store'])->name('families.store');
                Route::delete('family/membership', [Member\FamilyController::class, 'leave'])->name('family.leave');
                Route::post('families/{family}/requests', [Member\FamilyJoinRequestController::class, 'store'])->middleware('throttle:30,1')->name('family.requests.store');
                Route::delete('family-requests/{familyJoinRequest}', [Member\FamilyJoinRequestController::class, 'destroy'])->middleware('throttle:30,1')->name('family.requests.destroy');
                Route::put('family-requests/{familyJoinRequest}/accept', [Member\FamilyJoinRequestController::class, 'accept'])->name('family.requests.accept');
                Route::put('family-requests/{familyJoinRequest}/decline', [Member\FamilyJoinRequestController::class, 'decline'])->name('family.requests.decline');
                Route::put('family-requests/{familyJoinRequest}/undecline', [Member\FamilyJoinRequestController::class, 'undecline'])->name('family.requests.undecline');
                Route::get('families/{family}', [Member\FamilyController::class, 'show'])->name('families.show');

                /** Members invite people into their own family */
                Route::get('invitations', [Member\InvitationController::class, 'index'])->name('invitations.index');
                Route::post('invitations', [Member\InvitationController::class, 'store'])
                    ->middleware('throttle:30,1')
                    ->name('invitations.store');
                Route::delete('invitations/{invitation}', [Member\InvitationController::class, 'destroy'])
                    ->name('invitations.destroy');

                Route::get('units', [Member\UnitController::class, 'index'])->name('units.index');
                // The same page, its plan open for drawing (admins)
                Route::get('units/edit', [Member\UnitController::class, 'index'])
                    ->middleware('can:update,project')
                    ->name('units.edit');
                Route::get('units/{unit}', [Member\UnitController::class, 'show'])->name('units.show');

                Route::middleware(EnsureFeature::class . ':events')->group(function () {
                    Route::get('events', [Member\EventController::class, 'index'])->name('events.index');
                    Route::get('events/{event}', [Member\EventController::class, 'show'])->name('events.show');
                    Route::put('events/{event}/rsvp', [Member\EventController::class, 'rsvp'])->name('events.rsvp');
                });

                /** The chat: conversations between its people, one on one or in groups */
                Route::middleware(EnsureFeature::class . ':chat')->group(function () {
                    Route::get('chat', [Member\ChatController::class, 'index'])->name('chat.index');
                    Route::post('chat', [Member\ChatController::class, 'store'])->middleware('throttle:30,1')->name('chat.store');
                    Route::get('chat/panel', [Member\ChatController::class, 'panel'])->name('chat.panel');
                    Route::post('chat/welcomed', [Member\ChatController::class, 'welcomed'])->name('chat.welcomed');
                    Route::get('chat/{conversation}', [Member\ChatController::class, 'show'])->name('chat.show');
                    Route::put('chat/{conversation}', [Member\ChatController::class, 'update'])->name('chat.update');
                    Route::put('chat/{conversation}/pin', [Member\ChatController::class, 'pin'])->name('chat.pin');
                    Route::delete('chat/{conversation}', [Member\ChatController::class, 'leave'])->name('chat.leave');
                    Route::post('chat/{conversation}/messages', [Member\ChatController::class, 'send'])->middleware('throttle:120,1')->name('chat.send');
                    Route::put('chat/messages/{message}', [Member\ChatController::class, 'updateMessage'])->middleware('throttle:120,1')->name('chat.messages.update');
                    Route::delete('chat/messages/{message}', [Member\ChatController::class, 'destroyMessage'])->name('chat.messages.destroy');
                    Route::post('chat/messages/{message}/report', [Member\ChatController::class, 'report'])->middleware('throttle:10,1')->name('chat.report');
                    Route::post('chat/admin', [Member\ChatController::class, 'writeToAdmin'])->middleware('throttle:30,1')->name('chat.admin');
                });

                /** The forum: topics, each a conversation */
                Route::middleware(EnsureFeature::class . ':forum')->group(function () {
                    Route::get('forum', [Member\ForumController::class, 'index'])->name('forum.index');
                    Route::post('forum', [Member\ForumController::class, 'store'])->middleware('throttle:20,1')->name('forum.store');
                    Route::get('forum/{topic}', [Member\ForumController::class, 'show'])->name('forum.show');
                    Route::put('forum/{topic}', [Member\ForumController::class, 'update'])->name('forum.update');
                    Route::delete('forum/{topic}', [Member\ForumController::class, 'destroy'])->name('forum.destroy');
                    Route::post('forum/{topic}/posts', [Member\ForumController::class, 'reply'])->middleware('throttle:60,1')->name('forum.reply');
                    Route::put('forum/posts/{post}', [Member\ForumController::class, 'updatePost'])->name('forum.posts.update');
                    Route::delete('forum/posts/{post}', [Member\ForumController::class, 'destroyPost'])->name('forum.posts.destroy');
                });

                Route::middleware(EnsureFeature::class . ':gallery,files')->group(function () {
                    // Each share reads its files as they come (their types, their pixels): a few a minute are plenty
                    Route::resource('media', Member\MediaController::class)->except('create', 'edit')->parameters(['media' => 'media'])
                        ->middlewareFor('store', 'throttle:10,1');
                    Route::get('media/{media}/file', [Member\MediaFileController::class, 'file'])->name('media.file');
                    Route::get('media/{media}/thumbnail', [Member\MediaFileController::class, 'thumbnail'])->name('media.thumbnail');
                });

                Route::get('lottery', [Member\LotteryController::class, 'show'])->name('lottery.show');
                Route::put('lottery/preferences', [Member\LotteryController::class, 'rank'])->middleware('throttle:120,1')->name('lottery.preferences');
                Route::get('lottery/runs/{lotteryRun}', [Member\LotteryController::class, 'record'])->name('lottery.record');
                Route::get('lottery/models.txt', [Member\LotteryController::class, 'models'])->name('lottery.models');
                Route::get('lottery/runs/{lotteryRun}/record.json', [Member\LotteryController::class, 'download'])
                    ->name('lottery.download');
                Route::get('lottery/runs/{lotteryRun}/record.zip', [Member\LotteryController::class, 'audit'])
                    ->name('lottery.audit');

                /**
                 * The project admin area
                 */
                Route::prefix('manage')->name('manage.')->middleware('can:update,project')->group(function () {
                    Route::get('/', Manage\OverviewController::class)->name('overview');

                    Route::get('settings', [Manage\SettingsController::class, 'edit'])->name('settings.edit');
                    Route::put('settings', [Manage\SettingsController::class, 'update'])->name('settings.update');
                    Route::delete('settings', [Manage\SettingsController::class, 'destroy'])->name('settings.destroy');
                    // Each request tells every superadmin: a few a day are plenty
                    Route::post('approval', [Manage\SettingsController::class, 'requestApproval'])
                        ->middleware('throttle:3,60')
                        ->name('approval.request');

                    // The project's lists, as spreadsheets
                    Route::get('export/people.csv', [Manage\ExportController::class, 'people'])->name('export.people');
                    Route::get('export/families.csv', [Manage\ExportController::class, 'families'])->name('export.families');
                    Route::get('export/units.csv', [Manage\ExportController::class, 'units'])->name('export.units');

                    Route::put('people/{member}', [Manage\PeopleController::class, 'update'])->name('people.update');
                    Route::delete('people/{member}', [Manage\PeopleController::class, 'destroy'])->name('people.destroy');

                    Route::get('invitations', [Manage\InvitationController::class, 'index'])->name('invitations.index');
                    Route::post('invitations', [Manage\InvitationController::class, 'store'])
                        ->middleware('throttle:60,1')
                        ->name('invitations.store');
                    Route::delete('invitations/{invitation}', [Manage\InvitationController::class, 'destroy'])
                        ->name('invitations.destroy');

                    Route::post('join-requests/{joinRequest}', [Manage\JoinRequestController::class, 'accept'])
                        ->name('join_requests.accept');
                    Route::delete('join-requests/{joinRequest}', [Manage\JoinRequestController::class, 'decline'])
                        ->name('join_requests.decline');

                    Route::resource('families', Manage\FamilyController::class)->only('store', 'update', 'destroy');
                    Route::resource('unit_types', Manage\UnitTypeController::class)
                        ->only('store', 'update', 'destroy')
                        ->parameters(['unit_types' => 'unitType']);
                    Route::resource('units', Manage\UnitController::class)->only('store', 'update', 'destroy');
                    Route::put('plan', [Manage\PlanController::class, 'update'])->name('plan.update');
                    Route::post('plan/editor', [Manage\PlanController::class, 'lock'])->name('plan.lock');
                    Route::delete('plan/editor', [Manage\PlanController::class, 'unlock'])->name('plan.unlock');
                    Route::resource('events', Manage\EventController::class)->only('store', 'update', 'destroy')
                        ->middleware(EnsureFeature::class . ':events');
                    Route::put('archive/{kind}/{id}', [Manage\ArchiveController::class, 'restore'])->whereNumber('id')->name('archive.restore');
                    Route::delete('archive/families/{id}', [Manage\ArchiveController::class, 'destroyFamily'])->whereNumber('id')->name('archive.families.destroy');

                    Route::put('lottery', [Manage\LotteryController::class, 'schedule'])->name('lottery.schedule');
                    Route::post('lottery/runs', [Manage\LotteryController::class, 'run'])->name('lottery.run');
                    Route::post('lottery/runs/{lotteryRun}/invalidation', [Manage\LotteryController::class, 'invalidate'])
                        ->name('lottery.invalidate');
                });
            });
    });

    /**
     * The platform console
     */
    Route::prefix('admin')->name('admin.')->middleware(['module:platform', EnsureSuperadmin::class])->group(function () {
        Route::get('/', [Platform\ProjectController::class, 'index'])->name('projects.index');
        Route::put('projects/{project}/approval', [Platform\ProjectController::class, 'approve'])->name('projects.approve');
        Route::put('projects/{project}/restoration', [Platform\ProjectController::class, 'restore'])
            ->name('projects.restore')->withTrashed();
        Route::delete('projects/{project}', [Platform\ProjectController::class, 'destroy'])
            ->middleware('password.confirm')
            ->name('projects.destroy')->withTrashed();
        Route::get('users', [Platform\UserController::class, 'index'])->name('users.index');
        Route::put('users/{user}/blocked', [Platform\UserController::class, 'block'])->name('users.block');
        Route::delete('users/{user}', [Platform\UserController::class, 'destroy'])->middleware('password.confirm')->name('users.destroy');
        Route::put('users/{user}/superadmin', [Platform\UserController::class, 'superadmin'])->middleware('password.confirm')->name('users.superadmin');
        Route::get('superadmins', [Platform\UserController::class, 'superadmins'])->name('superadmins.index');
        Route::post('superadmins', [Platform\UserController::class, 'grant'])->middleware('password.confirm')->name('superadmins.store');
        Route::delete('superadmins/invitations/{invitation}', [Platform\UserController::class, 'revokeInvitation'])->name('superadmins.invitations.destroy');
        Route::inertia('lab', 'Platform/Lab')->name('lab');
        Route::get('activity', [Platform\ActivityController::class, 'index'])->name('activity.index');
        Route::get('errors', [Platform\ErrorController::class, 'index'])->name('errors.index');
        Route::get('errors/{error}/trace', [Platform\ErrorController::class, 'trace'])->name('errors.trace');
        Route::get('reports', [Platform\ReportController::class, 'index'])->name('reports.index');
        Route::delete('errors/{error}', [Platform\ErrorController::class, 'destroy'])->name('errors.destroy');
        Route::get('settings', [Platform\SettingsController::class, 'edit'])->name('settings.edit');
        Route::put('settings', [Platform\SettingsController::class, 'update'])->name('settings.update');

        Route::middleware('can:deploy')->prefix('deployments')->name('deployments.')->group(function () {
            Route::get('/', [Platform\DeploymentController::class, 'index'])->name('index');
            Route::middleware(['throttle:6,1', 'password.confirm'])->group(function () {
                Route::post('dev', [Platform\DeploymentController::class, 'dev'])->name('dev');
                Route::post('production', [Platform\DeploymentController::class, 'production'])->name('production');
                Route::post('rollback', [Platform\DeploymentController::class, 'rollback'])->name('rollback');
                Route::post('fresh', [Platform\DeploymentController::class, 'fresh'])->name('fresh');
            });
        });
    });
});

/**
 * Open lotteries: no accounts, a link each
 */
Route::prefix('l')->name('open.')->middleware('module:open_lottery')->group(function () {
    Route::post('/', [OpenLotteryController::class, 'store'])->middleware('throttle:10,60')->name('store');

    Route::prefix('{openLottery}')->scopeBindings()->group(function () {
        Route::get('/', [OpenLotteryController::class, 'show'])->name('show');
        Route::get('record.json', [OpenLotteryController::class, 'record'])->middleware('throttle:60,1')->name('record');
        Route::get('me/{key}', [OpenLotteryController::class, 'returning'])->middleware('throttle:20,1')->name('me');
        Route::get('organize/{key}', [OpenLotteryController::class, 'organize'])->middleware('throttle:20,1')->name('organize');

        Route::post('people', [OpenLotteryController::class, 'join'])->middleware('throttle:20,1')->name('join');
        Route::delete('people/me', [OpenLotteryController::class, 'leave'])->middleware('throttle:60,1')->name('leave');
        Route::delete('people/{participant}', [OpenLotteryController::class, 'removePerson'])->middleware('throttle:60,1')->name('people.remove');
        Route::put('ranking', [OpenLotteryController::class, 'rank'])->middleware('throttle:60,1')->name('rank');
        Route::post('items', [OpenLotteryController::class, 'addItem'])->middleware('throttle:60,1')->name('items.store');
        Route::delete('items/{item}', [OpenLotteryController::class, 'removeItem'])->middleware('throttle:60,1')->name('items.remove');
        Route::post('run', [OpenLotteryController::class, 'run'])->middleware('throttle:6,1')->name('run');
    });
});

/**
 * An address that leads nowhere: answered by the app, signed in or not, so the error page
 * has everything every page has (the language, the person, the routes)
 */
Route::fallback(fn () => abort(404));
