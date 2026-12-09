<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Sent right after a creator or publisher signs up. */
class WelcomeMail extends Mailable
{
    use Queueable, SerializesModels;

    /** @param 'creator'|'publisher' $kind */
    public function __construct(
        public string $name,
        public string $email,
        public string $kind,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Welcome to '.config('app.name', 'Upclift'));
    }

    public function content(): Content
    {
        $base = rtrim((string) config('upclift.frontend_url', 'https://upclift.com'), '/');
        $isPublisher = $this->kind === 'publisher';
        $loginUrl = $base.($isPublisher ? '/publisher/login' : '/creator/login');
        $name = e($this->name ?: 'there');
        $email = e($this->email);
        $role = $isPublisher ? 'publisher' : 'creator';
        $next = $isPublisher
            ? 'Our team is reviewing your application. We will email you as soon as your publisher account is verified and your dashboard unlocks.'
            : 'Finish your profile and onboarding. Our team verifies new creator accounts, and we will email you when yours is approved.';

        return new Content(
            htmlString: <<<HTML
                <div style="font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5;color:#0A2150">
                  <h2 style="margin:0 0 12px">Welcome to Upclift, {$name}!</h2>
                  <p>Your {$role} account has been created with <strong>{$email}</strong>.</p>
                  <p>{$next}</p>
                  <p><a href="{$loginUrl}" style="display:inline-block;padding:12px 20px;background:#0A5FCF;color:#fff;border-radius:999px;text-decoration:none;font-weight:600">Sign in</a></p>
                  <p style="color:#64748b;font-size:13px">If you did not create this account, you can ignore this email or contact support.</p>
                </div>
                HTML
        );
    }
}
