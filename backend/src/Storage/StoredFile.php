<?php

declare(strict_types=1);

namespace App\Storage;

final class StoredFile
{
    public function __construct(
        public readonly string $provider,
        public readonly string $container,
        public readonly string $path,
        public readonly ?string $externalId,
        public readonly ?string $webUrl,
        public readonly string $mimeType,
        public readonly int $sizeBytes,
        public readonly string $checksumSha256,
    ) {
    }
}
