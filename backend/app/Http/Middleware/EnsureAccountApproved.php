<?php

namespace App\Http\Middleware;

use App\Models\Publisher;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Locks creator / publisher data + actions until an admin has verified the account.
 *
 * Usage: ->middleware('account.approved:creator') or ('account.approved:publisher').
 * A pending account can still sign in and see the "under verification" screen, but every
 * API behind this middleware answers 403 ACCOUNT_PENDING_APPROVAL.
 */
class EnsureAccountApproved
{
    public function handle(Request $request, Closure $next, string $kind = 'creator'): Response
    {
        $user = $request->user();
        if (! $user || $user->hasRole('admin')) {
            return $next($request);
        }

        $status = null; // null = nothing to enforce

        if ($kind === 'creator') {
            $creator = $user->creator;
            if (
                $creator
                && $creator->onboarding_completed_at
                && Schema::hasColumn('creators', 'approval_status')
            ) {
                $current = $creator->approval_status ?? 'incomplete';
                // Incomplete profiles stay unlocked so creators can finish bio /
                // socials / niches. Only pending + rejected are gated.
                $status = in_array($current, ['pending', 'rejected'], true)
                    ? $current
                    : null;
            }
        } elseif ($kind === 'publisher') {
            $membership = $user->publisherUsers()
                ->where('is_active', true)
                ->with('publisher')
                ->first();
            $publisher = $membership?->publisher;
            if ($publisher && ! $publisher->isActivated()) {
                $status = $publisher->status === Publisher::STATUS_REJECTED ? 'rejected' : 'pending';
            }
        }

        if ($status === null) {
            return $next($request);
        }

        return $this->deny($status);
    }

    private function deny(string $status): JsonResponse
    {
        $rejected = $status === 'rejected';

        return response()->json([
            'success' => false,
            'error' => [
                'code' => $rejected ? 'ACCOUNT_REJECTED' : 'ACCOUNT_PENDING_APPROVAL',
                'message' => $rejected
                    ? 'Your account was not approved. Please contact support.'
                    : 'Your account is under verification (24–48 hours). You can use it once it is verified.',
                'details' => null,
            ],
            'meta' => ['request_id' => (string) Str::uuid()],
        ], 403);
    }
}
