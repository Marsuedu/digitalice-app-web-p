<?php

declare(strict_types=1);

namespace App\Storage;

use RuntimeException;

final class LocalStorageProvider implements StorageProviderInterface
{
    public function __construct(private readonly string $basePath, private readonly string $publicBaseUrl)
    {
    }

    public function upload(array $uploadedFile, string $objectKey, string $mimeType): StoredFile
    {
        $targetPath = rtrim($this->basePath, '/') . '/' . ltrim($objectKey, '/');
        $targetDir = dirname($targetPath);
        if (!is_dir($targetDir) && !mkdir($targetDir, 0775, true) && !is_dir($targetDir)) {
            throw new RuntimeException('No se pudo crear el directorio local de almacenamiento.');
        }

        if (!move_uploaded_file($uploadedFile['tmp_name'], $targetPath)) {
            throw new RuntimeException('No se pudo almacenar el archivo localmente.');
        }

        return new StoredFile(
            'local',
            'local',
            $objectKey,
            null,
            rtrim($this->publicBaseUrl, '/') . '/uploads/' . ltrim($objectKey, '/'),
            $mimeType,
            (int) filesize($targetPath),
            hash_file('sha256', $targetPath),
        );
    }
}
