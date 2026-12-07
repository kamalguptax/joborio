<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Master dashboard (/api/v1/admin/*) is reachable only with a token that was
 * issued by POST /auth/admin/login (token name "admin"). Tokens from the
 * creator / brand / publisher / universal login never open the admin API,
 * even when the same account also has the admin role.
 */
class EnsureAdminSession
{
    public const TOKEN_NAME = 'admin';

    public static function isAdminSession(Request $request): bool
    {
        return $request->user()?->currentAccessToken()?->name === self::TOKEN_NAME;
    }

    public function handle(Request $request, Closure $next): Response
    {
        if (! self::isAdminSession($request)) {
            return response()->json([
                'success' => false,
                'error' => [
                    'code' => 'ADMIN_LOGIN_REQUIRED',
                    'message' => 'Sign in at /admin/login to open the master dashboard.',
                ],
            ], 403);
        }

        return $next($request);
    }
}
