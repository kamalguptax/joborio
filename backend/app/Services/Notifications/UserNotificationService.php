<?php

namespace App\Services\Notifications;

use App\Mail\UpcliftNotificationMail;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class UserNotificationService
{
    public function notify(
        User $user,
        string $type,
        string $title,
        string $body,
        array $meta = [],
    ): UserNotification {
        $row = UserNotification::create([
            'user_id' => $user->id,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'meta' => $meta,
        ]);

        Log::info('upclift.notification', [
            'user_id' => $user->id,
            'type' => $type,
            'title' => $title,
        ]);

        $this->sendEmailIfEnabled($user, $type, $title, $body);

        return $row;
    }

    /**
     * Same in-app notification for many users in a few bulk inserts (no email).
     * Used for broadcasts such as "a new campaign is live".
     *
     * @param  iterable<int>  $userIds
     */
    public function notifyMany(
        iterable $userIds,
        string $type,
        string $title,
        string $body,
        array $meta = [],
    ): int {
        $now = now();
        $json = json_encode($meta);
        $count = 0;
        $batch = [];

        $flush = function () use (&$batch, &$count) {
            if ($batch !== []) {
                UserNotification::query()->insert($batch);
                $count += count($batch);
                $batch = [];
            }
        };

        foreach (collect($userIds)->unique() as $userId) {
            $batch[] = [
                'user_id' => (int) $userId,
                'type' => $type,
                'title' => $title,
                'body' => $body,
                'meta' => $json,
                'read_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];

            if (count($batch) >= 500) {
                $flush();
            }
        }
        $flush();

        return $count;
    }

    public function notifyCreatorUser(
        \App\Models\Creator $creator,
        string $type,
        string $title,
        string $body,
        array $meta = [],
    ): ?UserNotification {
        $user = $creator->user;
        if (! $user) {
            return null;
        }

        return $this->notify($user, $type, $title, $body, $meta);
    }

    private function sendEmailIfEnabled(User $user, string $type, string $title, string $body): void
    {
        if (! config('upclift.notifications.email_enabled', true)) {
            return;
        }

        if (! $user->email) {
            return;
        }

        $skip = config('upclift.notifications.email_skip_types', []);
        if (in_array($type, $skip, true)) {
            return;
        }

        try {
            Mail::to($user->email)->send(new UpcliftNotificationMail($title, $body, $type));
        } catch (\Throwable $e) {
            Log::warning('upclift.notification_email_failed', [
                'user_id' => $user->id,
                'type' => $type,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
