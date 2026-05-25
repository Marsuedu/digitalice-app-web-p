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
