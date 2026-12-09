<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;

/** php artisan mail:test you@example.com  — sends one mail and prints the real SMTP error if it fails. */
class MailTestCommand extends Command
{
    protected $signature = 'mail:test {to : Address to send the test email to}';

    protected $description = 'Send a test email and show the exact error if sending fails';

    public function handle(): int
    {
        $this->line('Mailer : '.config('mail.default'));
        $this->line('Host   : '.config('mail.mailers.smtp.host').':'.config('mail.mailers.smtp.port'));
        $this->line('From   : '.config('mail.from.address'));

        try {
            Mail::raw('Upclift mail test. If you can read this, email sending works.', function ($m) {
                $m->to($this->argument('to'))->subject('Upclift mail test');
            });
        } catch (\Throwable $e) {
            $this->error('FAILED: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->info('Sent. Check the inbox and spam folder of '.$this->argument('to').'.');
        if (config('mail.default') === 'log') {
            $this->warn('MAIL_MAILER=log: nothing was delivered, it was only written to storage/logs/laravel.log.');
        }

        return self::SUCCESS;
    }
}
