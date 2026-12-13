<?php

namespace Tests\Feature;

use App\Exceptions\DomainConflictException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

class ApiErrorResponseTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware('api')->group(function (): void {
            Route::get('/api/testing/forbidden', static function (): never {
                throw new AuthorizationException;
            });
            Route::get('/api/testing/conflict', static function (): never {
                throw new DomainConflictException('La ressource est déjà utilisée.', 'TEST_CONFLICT');
            });
            Route::get('/api/testing/failure', static function (): never {
                throw new RuntimeException('Sensitive implementation detail.');
            });
        });
    }

    public function test_returns_standard_401_response(): void
    {
        $response = $this->getJson('/api/v1/auth/me');

        $this->assertStandardError($response, 401, 'AUTHENTICATION_REQUIRED');
        $response->assertJsonPath('message', 'Authentification requise.');
    }

    public function test_returns_standard_403_response(): void
    {
        $response = $this->getJson('/api/testing/forbidden');

        $this->assertStandardError($response, 403, 'AUTHORIZATION_DENIED');
        $response->assertJsonPath('message', 'Vous n’êtes pas autorisé à effectuer cette action.');
    }

    public function test_localizes_api_validation_and_unmatched_routes_without_leaking_between_requests(): void
    {
        $this->postJson('/api/v1/auth/login', [], [...$this->spaHeaders(), 'Accept-Language' => 'en'])
            ->assertUnprocessable()
            ->assertHeader('Content-Language', 'en')
            ->assertJsonPath('code', 'VALIDATION_FAILED')
            ->assertJsonPath('errors.email.0', 'The email address is required.');

        $this->getJson('/api/v1/missing-resource', ['Accept-Language' => 'en'])
            ->assertNotFound()
            ->assertJsonPath('message', 'The requested resource cannot be found.');

        $this->getJson('/api/v1/auth/me', ['Accept-Language' => 'de'])
            ->assertUnauthorized()
            ->assertHeader('Content-Language', 'fr')
            ->assertJsonPath('message', 'Authentification requise.');
    }

    public function test_returns_standard_404_response(): void
    {
        $response = $this->getJson('/api/v1/missing-resource');

        $this->assertStandardError($response, 404, 'RESOURCE_NOT_FOUND');
        $response->assertJsonPath('message', 'La ressource demandée est introuvable.');
    }

    public function test_returns_standard_409_response(): void
    {
        $response = $this->getJson('/api/testing/conflict');

        $this->assertStandardError($response, 409, 'TEST_CONFLICT');
    }

    public function test_returns_standard_422_response_with_validation_errors(): void
    {
        $response = $this
            ->withHeaders($this->spaHeaders())
            ->postJson('/api/v1/auth/login');

        $this->assertStandardError($response, 422, 'VALIDATION_FAILED');
        $response
            ->assertJsonPath('message', 'Les données transmises sont invalides.')
            ->assertJsonValidationErrors(['email', 'password'])
            ->assertJsonPath('errors.email.0', 'L’adresse e-mail est obligatoire.')
            ->assertJsonPath('errors.password.0', 'Le mot de passe est obligatoire.');
    }

    public function test_returns_standard_429_response_after_login_limit_is_exceeded(): void
    {
        $response = null;

        for ($attempt = 1; $attempt <= 6; $attempt++) {
            $response = $this
                ->withServerVariables(['REMOTE_ADDR' => '192.0.2.55'])
                ->withHeaders($this->spaHeaders())
                ->postJson('/api/v1/auth/login', [
                    'email' => 'rate-limit@ucg.test',
                    'password' => 'invalid-password',
                ]);
        }

        $this->assertInstanceOf(TestResponse::class, $response);
        $this->assertStandardError($response, 429, 'RATE_LIMIT_EXCEEDED');
        $response->assertJsonPath('message', 'Trop de tentatives. Veuillez réessayer plus tard.');
    }

    public function test_returns_safe_standard_500_response_without_debug_details(): void
    {
        $response = $this->getJson('/api/testing/failure');

        $this->assertStandardError($response, 500, 'INTERNAL_ERROR');
        $response
            ->assertJsonPath('message', 'Une erreur interne est survenue.')
            ->assertJsonMissing(['exception'])
            ->assertJsonMissing(['file'])
            ->assertJsonMissing(['trace'])
            ->assertJsonMissing(['message' => 'Sensitive implementation detail.']);
    }

    /** @param TestResponse<Response> $response */
    private function assertStandardError(TestResponse $response, int $status, string $code): void
    {
        $response
            ->assertStatus($status)
            ->assertJsonPath('code', $code)
            ->assertJsonStructure([
                'message',
                'code',
                'errors',
                'meta' => ['request_id'],
            ]);

        $this->assertSame(
            $response->json('meta.request_id'),
            $response->headers->get('X-Request-ID'),
        );
    }

    /** @return array<string, string> */
    private function spaHeaders(): array
    {
        return [
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ];
    }
}
