<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Email sent to a creator / publisher when an admin changes their account. */
class AccountStatusChangedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $user,
        public string $subjectLine,
        public string $heading,
        public string $message,
        public ?string $reason = null,
        public ?string $buttonLabel = null,
        public ?string $buttonUrl = null,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->subjectLine);
    }

    public function content(): Content
    {
        return new Content(
            markdown: 'mail.account-status-changed',
            with: [
                'name' => $this->user->name,
                'heading' => $this->heading,
                'messageText' => $this->message,
                'reason' => $this->reason,
                'buttonLabel' => $this->buttonLabel,
                'buttonUrl' => $this->buttonUrl,
            ],
        );
    }
}
