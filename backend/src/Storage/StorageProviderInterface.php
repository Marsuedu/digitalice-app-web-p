<?php

declare(strict_types=1);

namespace App\Storage;

interface StorageProviderInterface
{
    public function upload(array $uploadedFile, string $objectKey, string $mimeType): StoredFile;
}
