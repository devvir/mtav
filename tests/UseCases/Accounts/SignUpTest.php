<?php

use App\Models\User;
use App\Notifications\AccountExistsNotice;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Contracts\Validation\UncompromisedVerifier;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;

/**
 * Anyone signs up; whether an address already has an account is nobody's business. The answer
 * is the same either way, an email sent: the link confirming a new account, or, to an account
 * that exists, where to sign in. Nothing is opened on an address that has one.
 */

beforeEach(fn () => Notification::fake());

function signUp($test, string $email = 'ana@example.com')
{
    return $test->post(route('register'), [
        'firstname' => 'Ana', 'email' => $email, 'password' => 'a-Strong-pass-123', 'password_confirmation' => 'a-Strong-pass-123',
    ]);
}

it('opens an account and sends the link that confirms it, followed once signed in', function () {
    signUp($this)->assertRedirect(route('login'))
        ->assertSessionHas('info', __('flash.signed_up', ['email' => 'ana@example.com']));

    $ana = User::firstWhere('email', 'ana@example.com');
    expect($ana)->not->toBeNull()->hasVerifiedEmail()->toBeFalse();
    Notification::assertSentTo($ana, VerifyEmailNotification::class);
    $this->assertGuest();

    // The link leads to signing in, and back to it
    $link = URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $ana->id, 'hash' => sha1($ana->email)]);
    $this->get($link)->assertRedirect(route('login'));
    $this->post(route('login'), ['email' => 'ana@example.com', 'password' => 'a-Strong-pass-123'])->assertRedirect($link);
    $this->get($link);

    expect($ana->fresh()->hasVerifiedEmail())->toBeTrue();
});

it('answers the same for an address that has an account, telling its owner by email alone', function () {
    $ana = aUser(['email' => 'ana@example.com', 'firstname' => 'Ana', 'password' => 'Her-own-pass-1']);

    signUp($this, 'Ana@Example.com')->assertRedirect(route('login'))
        ->assertSessionHas('info', __('flash.signed_up', ['email' => 'ana@example.com']))
        ->assertSessionHasNoErrors();

    expect(User::where('email', 'ana@example.com')->count())->toBe(1)
        ->and(Hash::check('Her-own-pass-1', $ana->fresh()->password))->toBeTrue();
    Notification::assertSentTo($ana, AccountExistsNotice::class);
    Notification::assertNotSentTo($ana, VerifyEmailNotification::class);
    $this->assertGuest();
});

it('tells the owner once an hour at most, however many times someone tries', function () {
    $ana = aUser(['email' => 'ana@example.com']);

    signUp($this);
    signUp($this);

    Notification::assertSentToTimes($ana, AccountExistsNotice::class, 1);

    $this->travel(61)->minutes();
    signUp($this);
    Notification::assertSentToTimes($ana, AccountExistsNotice::class, 2);
});

it('writes to the owner where to sign in', function () {
    $ana = aUser(['email' => 'ana@example.com', 'firstname' => 'Ana']);

    $html = (string) (new AccountExistsNotice())->toMail($ana)->render();

    expect($html)->toContain('href="' . route('login') . '"')->toContain(__('emails.account_exists_forgot'));
});

describe('Where demo sign-in exists', function () {
    beforeEach(fn () => config(['app.deployment' => 'staging']));

    it('opens no account at a demo domain: anyone could enter it with no password', function (string $email) {
        signUp($this, $email)->assertSessionHasErrors('email');

        expect(User::count())->toBe(0);
    })->with(['ana@example.com', 'Ana@EXAMPLE.org', 'ana@example.net']);

    it('still opens one at any other address, a demo domain in its name included', function (string $email) {
        signUp($this, $email)->assertSessionHasNoErrors();

        expect(User::sole()->email)->toBe($email);
    })->with(['ana@gmail.com', 'ana@example.com.uy', 'example.com@gmail.com']);
});

describe('The password', function () {
    /** Have I Been Pwned as it answers: the hash suffixes it knows under the prefix asked, with how often each leaked */
    function pwnedKnowing(string $password): void
    {
        app()->forgetInstance(UncompromisedVerifier::class);
        $hash = strtoupper(sha1($password));
        Http::fake([
            'api.pwnedpasswords.com/range/' . substr($hash, 0, 5) => Http::response('0000000000000000000000000000000000A:1' . "\r\n" . substr($hash, 5) . ':42'),
        ]);
    }

    it('is never one known from a data leak', function () {
        pwnedKnowing('a-Strong-pass-123');

        signUp($this)->assertSessionHasErrors('password');

        expect(User::count())->toBe(0);
        Http::assertSent(fn ($request) => str_starts_with($request->url(), 'https://api.pwnedpasswords.com/range/'));
    });

    it('is taken when it leaked nowhere, or nobody answers whether it did', function (int $status) {
        app()->forgetInstance(UncompromisedVerifier::class);
        Http::fake(['*' => Http::response('', $status)]);

        signUp($this)->assertSessionHasNoErrors();

        expect(User::count())->toBe(1);
    })->with(['leaked nowhere' => 200, 'no answer' => 503]);

    it('takes 8 characters at least', function () {
        $this->post(route('register'), ['firstname' => 'Ana', 'email' => 'ana@example.com', 'password' => 'a-Pass1', 'password_confirmation' => 'a-Pass1'])
            ->assertSessionHasErrors('password');
    });
});

it('never takes a password or a confirmed address from what a form fills in', function () {
    expect((new User())->isFillable('password'))->toBeFalse()
        ->and((new User())->isFillable('email_verified_at'))->toBeFalse()
        ->and((new User())->isFillable('is_superadmin'))->toBeFalse()
        ->and((new App\Models\SupportInvitation())->isFillable('id'))->toBeFalse();

    $this->post(route('register'), [
        'firstname'         => 'Ana', 'email' => 'ana@example.com', 'password' => 'a-Strong-pass-123', 'password_confirmation' => 'a-Strong-pass-123',
        'email_verified_at' => now()->toDateTimeString(), 'is_superadmin' => true,
    ])->assertSessionHasNoErrors();

    expect(User::sole())->hasVerifiedEmail()->toBeFalse()->isSuperadmin()->toBeFalse()
        ->and(Hash::check('a-Strong-pass-123', User::sole()->password))->toBeTrue();
});

it('sends the confirming link again to whoever asks for it, signed in and not confirmed yet', function () {
    $ana = aUser(['email_verified_at' => null]);

    $this->as($ana)->post(route('verification.send'))->assertSessionHas('success', __('flash.verification_sent'));
    Notification::assertSentTo($ana, VerifyEmailNotification::class);

    $confirmed = aUser();
    $this->as($confirmed)->post(route('verification.send'));
    Notification::assertNotSentTo($confirmed, VerifyEmailNotification::class);
});
