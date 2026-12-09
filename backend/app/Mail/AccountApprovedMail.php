<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class AccountApprovedMail extends Mailable
{
    use Queueable, SerializesModels;

    /** @param 'creator'|'publisher' $kind */
    public function __construct(public User $user, public string $kind) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your '.config('app.name').' account is verified',
        );
    }

    public function content(): Content
    {
        $base = rtrim((string) config('upclift.frontend_url'), '/');
        $path = $this->kind === 'publisher' ? '/publisher/dashboard' : '/creator/dashboard';

        return new Content(
            markdown: 'mail.account-approved',
            with: [
                'name' => $this->user->name,
                'kind' => $this->kind,
                'dashboardUrl' => $base.$path,
            ],
        );
    }
}
