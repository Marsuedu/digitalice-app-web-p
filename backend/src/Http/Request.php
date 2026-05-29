<?php

declare(strict_types=1);

namespace App\Http;

final class Request
{
    public static function input(string $key, mixed $default = null): mixed
    {
        if (isset($_POST[$key])) {
            return $_POST[$key];
        }

        $json = self::jsonBody();
        return $json[$key] ?? $default;
    }

    public static function file(string $key): ?array
    {
        return $_FILES[$key] ?? null;
    }

    public static function bearerUserId(): ?int
    {
        $headers = function_exists('apache_request_headers') ? apache_request_headers() : [];
        $authorization = $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? $headers['Authorization']
            ?? $headers['authorization']
            ?? '';
        if (!str_starts_with($authorization, 'Bearer ')) {
            return null;
        }

        $payload = json_decode(base64_decode(substr($authorization, 7), true) ?: '', true);
        $userId = (int) ($payload['user_id'] ?? 0);

        return $userId > 0 ? $userId : null;
    }

    private static function jsonBody(): array
    {
        static $body = null;
        if ($body !== null) {
            return $body;
        }

        $raw = file_get_contents('php://input');
        $decoded = json_decode($raw ?: '', true);
        $body = is_array($decoded) ? $decoded : [];

        return $body;
    }
}
