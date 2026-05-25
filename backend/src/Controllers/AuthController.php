<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Request;
use App\Http\Response;
use App\Repositories\UserRepository;

final class AuthController
{
    public function __construct(private readonly UserRepository $users)
    {
    }

    public function login(): void
    {
        $email = strtolower(trim((string) Request::input('email')));
        $password = (string) Request::input('password');

        if ($email === '' || $password === '') {
            Response::error('invalid_credentials', 'Ingresa correo y contraseña.', 422);
        }

        $user = $this->users->findByEmail($email);
        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            Response::error('invalid_credentials', 'Credenciales inválidas.', 401);
        }

        Response::json([
            'data' => [
                'token' => $this->makeToken((int) $user['id']),
                'user' => $this->publicUser($user),
            ],
        ]);
    }

    public function me(): void
    {
        $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (!str_starts_with($authorization, 'Bearer ')) {
            Response::error('unauthorized', 'Sesión no encontrada.', 401);
        }

        $payload = json_decode(base64_decode(substr($authorization, 7), true) ?: '', true);
        $userId = (int) ($payload['user_id'] ?? 0);
        $user = $userId > 0 ? $this->users->find($userId) : null;

        if (!$user) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        Response::json(['data' => ['user' => $user]]);
    }

    private function makeToken(int $userId): string
    {
        return base64_encode(json_encode([
            'user_id' => $userId,
            'issued_at' => time(),
        ], JSON_THROW_ON_ERROR));
    }

    private function publicUser(array $user): array
    {
        return [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'organization_name' => $user['organization_name'] ?? null,
        ];
    }
}
