<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;

final class Mailer
{
    public function send(string $to, string $subject, string $body): bool
    {
        if (!Config::bool('MAIL_ENABLED', false)) {
            return false;
        }

        $fromAddress = (string) Config::get('MAIL_FROM_ADDRESS', 'no-reply@example.com');
        $fromName = (string) Config::get('MAIL_FROM_NAME', 'Project Docs Platform');
        $headers = [
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'From: ' . $this->formatAddress($fromAddress, $fromName),
        ];

        return mail($to, $subject, $body, implode("\r\n", $headers));
    }

    private function formatAddress(string $email, string $name): string
    {
        $cleanName = str_replace(['"', "\r", "\n"], '', $name);

        return '"' . $cleanName . '" <' . $email . '>';
    }
}
