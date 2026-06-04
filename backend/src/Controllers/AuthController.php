<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Config\Config;
use App\Http\Request;
use App\Http\Response;
use App\Repositories\UserRepository;
use App\Services\Mailer;

final class AuthController
{
    public function __construct(private readonly UserRepository $users, private readonly ?Mailer $mailer = null)
    {
    }

    public function login(): void
    {
        $email = strtolower(trim((string) Request::input('email')));
        $password = (string) Request::input('password');
        $recaptchaToken = trim((string) Request::input('recaptcha_token', ''));

        if ($email === '' || $password === '') {
            Response::error('invalid_credentials', 'Ingresa correo y contraseña.', 422);
        }

        if (!$this->verifyRecaptcha($recaptchaToken)) {
            Response::error('invalid_recaptcha', 'Por favor, verifica que no eres un robot.', 422);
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
        $userId = Request::bearerUserId() ?? 0;
        $user = $userId > 0 ? $this->users->find($userId) : null;

        if (!$user) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        Response::json(['data' => ['user' => $this->publicUser($user)]]);
    }

    public function users(): void
    {
        $userId = Request::bearerUserId() ?? 0;
        if ($userId <= 0 || !$this->users->find($userId)) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        Response::json([
            'data' => array_map(fn (array $user) => $this->publicUser($user), $this->users->active()),
        ]);
    }

    public function uploadAvatar(): void
    {
        $userId = Request::bearerUserId() ?? 0;
        if ($userId <= 0 || !$this->users->find($userId)) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        $file = Request::file('avatar');
        if (!$file || (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            Response::error('invalid_file', 'Selecciona una imagen válida.', 422);
        }

        $tmpName = (string) ($file['tmp_name'] ?? '');
        $mimeType = mime_content_type($tmpName) ?: '';
        $extension = match ($mimeType) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => '',
        };

        if ($extension === '' || (int) ($file['size'] ?? 0) > 2 * 1024 * 1024) {
            Response::error('invalid_file', 'Sube una imagen JPG, PNG o WEBP de hasta 2 MB.', 422);
        }

        $directory = dirname(__DIR__, 2) . '/storage/uploads/avatars';
        if (!is_dir($directory)) {
            mkdir($directory, 0775, true);
        }

        $fileName = 'user-' . $userId . '-' . time() . '.' . $extension;
        $target = $directory . '/' . $fileName;
        if (!move_uploaded_file($tmpName, $target)) {
            Response::error('upload_failed', 'No se pudo guardar la foto.', 500);
        }

        $user = $this->users->setAvatarUrl($userId, '/storage/uploads/avatars/' . $fileName);
        Response::json(['data' => ['user' => $this->publicUser($user ?? [])]]);
    }

    public function updateProfile(): void
    {
        $userId = Request::bearerUserId() ?? 0;
        if ($userId <= 0 || !$this->users->find($userId)) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        $name = trim((string) Request::input('name'));
        $email = strtolower(trim((string) Request::input('email')));
        $phone = trim((string) Request::input('phone', ''));

        if ($name === '' || $email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('invalid_profile', 'Ingresa un nombre y correo válidos.', 422);
        }

        if ($this->users->emailBelongsToOtherUser($email, $userId)) {
            Response::error('email_taken', 'Ese correo ya está en uso por otro usuario.', 422);
        }

        $user = $this->users->updateProfile($userId, [
            'name' => $name,
            'email' => $email,
            'phone' => $phone,
        ]);

        $this->notify($email, 'Tus datos fueron actualizados', "Hola {$name},\n\nTus datos de perfil fueron actualizados correctamente.\n\nSi no realizaste este cambio, contacta al administrador.");

        Response::json(['data' => ['user' => $this->publicUser($user ?? [])]]);
    }

    public function updatePassword(): void
    {
        $userId = Request::bearerUserId() ?? 0;
        $user = $userId > 0 ? $this->users->findWithPassword($userId) : null;
        if (!$user) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        $currentPassword = (string) Request::input('current_password', '');
        $password = (string) Request::input('password', '');
        $passwordConfirmation = (string) Request::input('password_confirmation', '');

        if (!password_verify($currentPassword, (string) $user['password_hash'])) {
            Response::error('invalid_password', 'La contraseña actual no es correcta.', 422);
        }

        if ($password !== $passwordConfirmation) {
            Response::error('invalid_password_confirmation', 'La confirmación de contraseña no coincide.', 422);
        }

        if (!$this->isStrongPassword($password)) {
            Response::error('weak_password', 'La contraseña debe tener mínimo 8 caracteres, una mayúscula, un número y un carácter especial.', 422);
        }

        $this->users->updatePassword($userId, $password);
        $this->notify((string) $user['email'], 'Tu contraseña fue actualizada', "Hola {$user['name']},\n\nTu contraseña fue actualizada correctamente.\n\nSi no realizaste este cambio, contacta al administrador.");

        Response::json(['data' => ['password_changed' => true]]);
    }

    private function makeToken(int $userId): string
    {
        return base64_encode(json_encode([
            'user_id' => $userId,
            'issued_at' => time(),
        ], JSON_THROW_ON_ERROR));
    }

    private function isStrongPassword(string $password): bool
    {
        return strlen($password) >= 8
            && preg_match('/[A-Z]/', $password) === 1
            && preg_match('/[0-9]/', $password) === 1
            && preg_match('/[^A-Za-z0-9]/', $password) === 1;
    }

    private function notify(string $email, string $subject, string $body): void
    {
        $this->mailer?->send($email, $subject, $body);
    }

    private function verifyRecaptcha(string $token): bool
    {
        $secret = trim((string) Config::get('RECAPTCHA_SECRET_KEY', ''));
        if ($secret === '' || $token === '') {
            return false;
        }

        if ((string) Config::get('APP_ENV', 'local') === 'local'
            && $secret === '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe') {
            return true;
        }

        $curl = curl_init('https://www.google.com/recaptcha/api/siteverify');
        if ($curl === false) {
            return false;
        }

        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => http_build_query([
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $_SERVER['REMOTE_ADDR'] ?? '',
            ]),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_CONNECTTIMEOUT => 4,
        ]);

        $response = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);

        if ($response === false || $status < 200 || $status >= 300) {
            return false;
        }

        $payload = json_decode((string) $response, true);
        if (!is_array($payload) || ($payload['success'] ?? false) !== true) {
            return false;
        }

        $action = (string) ($payload['action'] ?? '');
        $score = (float) ($payload['score'] ?? 0);
        $minimumScore = (float) Config::get('RECAPTCHA_MIN_SCORE', '0.5');

        return $action === 'login' && $score >= $minimumScore;
    }

    private function publicUser(array $user): array
    {
        return [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'phone' => $user['phone'] ?? null,
            'organization_name' => $user['organization_name'] ?? null,
            'avatar_url' => $user['avatar_url'] ?? null,
            'is_global_admin' => $this->users->isGlobalAdmin((int) $user['id']),
        ];
    }
}
