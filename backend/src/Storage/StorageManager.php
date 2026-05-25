<?php

declare(strict_types=1);

namespace App\Storage;

use App\Config\Config;
use RuntimeException;

final class StorageManager
{
    public static function fromEnvironment(): StorageProviderInterface
    {
        $provider = strtolower((string) Config::get('STORAGE_PROVIDER', 'local'));

        if ($provider === 's3') {
            foreach (['S3_BUCKET', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as $required) {
                if (!Config::get($required)) {
                    throw new RuntimeException("Falta configurar {$required} para usar S3.");
                }
            }

            return new S3StorageProvider(
                (string) Config::get('S3_BUCKET'),
                (string) Config::get('S3_REGION', 'us-east-1'),
                (string) Config::get('S3_ENDPOINT', 'https://s3.amazonaws.com'),
                (string) Config::get('S3_PUBLIC_ENDPOINT', Config::get('S3_ENDPOINT', 'https://s3.amazonaws.com')),
                (string) Config::get('S3_ACCESS_KEY_ID'),
                (string) Config::get('S3_SECRET_ACCESS_KEY'),
                Config::bool('S3_USE_PATH_STYLE', false),
            );
        }

        $basePath = (string) Config::get('LOCAL_STORAGE_PATH', __DIR__ . '/../../storage/uploads');
        $publicBaseUrl = rtrim((string) Config::get('APP_URL', 'http://localhost:8080'), '/') . '/storage';

        return new LocalStorageProvider($basePath, $publicBaseUrl);
    }
}
