<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SetApiLanguage
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->is('api/*')) {
            return $next($request);
        }

        $previous = app()->getLocale();
        $language = $request->headers->get('Accept-Language');
        if (is_string($language) && in_array($language, config('tenancy.languages'), true)) {
            app()->setLocale($language);
        }

        try {
            $response = $next($request);
            $response->headers->set('Content-Language', app()->getLocale());
            $response->setVary('Accept-Language', false);

            return $response;
        } finally {
            app()->setLocale($previous);
        }
    }
}
