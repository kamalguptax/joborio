<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Sent right after a creator finishes onboarding. */
class OnboardingCompleteMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $name,
        public string $email,
        public ?string $handle = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your Upclift profile is complete');
    }

    public function content(): Content
    {
        $base = rtrim((string) config('upclift.frontend_url', 'https://upclift.com'), '/');
        $dashboardUrl = $base.'/creator/dashboard';
        $name = e($this->name ?: 'there');
        $pageLine = $this->handle
            ? '<p>Your public page: <a href="'.e($base.'/profile/@'.$this->handle).'">'.e($base.'/profile/@'.$this->handle).'</a></p>'
            : '';

        return new Content(
            htmlString: <<<HTML
                <div style="font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5;color:#0A2150">
                  <h2 style="margin:0 0 12px">You're all set, {$name}!</h2>
                  <p>Thanks for completing your Upclift onboarding. Your profile and preferences have been saved.</p>
                  <p>Our team now reviews new creator accounts. We will email you as soon as yours is approved and your dashboard unlocks.</p>
                  {$pageLine}
                  <p><a href="{$dashboardUrl}" style="display:inline-block;padding:12px 20px;background:#0A5FCF;color:#fff;border-radius:999px;text-decoration:none;font-weight:600">Open dashboard</a></p>
                  <p style="color:#64748b;font-size:13px">If you did not create this account, you can ignore this email or contact support.</p>
                </div>
                HTML
        );
    }
}
