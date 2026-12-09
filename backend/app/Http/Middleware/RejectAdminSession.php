<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * A token issued by /auth/admin/login belongs to the master dashboard only.
 * It must not open the creator, brand (employer), publisher or network APIs,
 * even when the same account also has one of those profiles.
 */
class RejectAdminSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if (EnsureAdminSession::isAdminSession($request)
            && $request->is(
                'api/*/creator/*',
                'api/*/employer/*',
                'api/*/publisher/*',
                'api/*/network/*',
            )) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ADMIN_SESSION_ONLY',
                    'message' => 'This session is for the admin console. Sign in with your creator, brand or publisher account.',
                ],
            ], 403);
        }

        return $next($request);
    }
}
