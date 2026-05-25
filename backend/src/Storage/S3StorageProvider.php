<?php

declare(strict_types=1);

namespace App\Storage;

use RuntimeException;

final class S3StorageProvider implements StorageProviderInterface
{
    public function __construct(
        private readonly string $bucket,
        private readonly string $region,
        private readonly string $endpoint,
        private readonly string $publicEndpoint,
        private readonly string $accessKeyId,
        private readonly string $secretAccessKey,
        private readonly bool $usePathStyle = true,
    ) {
    }

    public function upload(array $uploadedFile, string $objectKey, string $mimeType): StoredFile
    {
        $tmpName = $uploadedFile['tmp_name'] ?? null;
        if (!$tmpName || !is_file($tmpName)) {
            throw new RuntimeException('Archivo temporal no disponible para S3.');
        }

        $payloadHash = hash_file('sha256', $tmpName);
        $date = gmdate('Ymd');
        $amzDate = gmdate('Ymd\THis\Z');
        $encodedKey = $this->encodePath($objectKey);
        $requestUrl = $this->objectUrl($this->endpoint, $encodedKey);
        $urlParts = parse_url($requestUrl);
        $host = $urlParts['host'] ?? '';
        if (isset($urlParts['port'])) {
            $host .= ':' . $urlParts['port'];
        }

        $canonicalUri = $urlParts['path'] ?? '/';
        $signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
        $canonicalHeaders = implode("\n", [
            'content-type:' . $mimeType,
            'host:' . $host,
            'x-amz-content-sha256:' . $payloadHash,
            'x-amz-date:' . $amzDate,
        ]) . "\n";

        $canonicalRequest = implode("\n", [
            'PUT',
            $canonicalUri,
            '',
            $canonicalHeaders,
            $signedHeaders,
            $payloadHash,
        ]);

        $credentialScope = "{$date}/{$this->region}/s3/aws4_request";
        $stringToSign = implode("\n", [
            'AWS4-HMAC-SHA256',
            $amzDate,
            $credentialScope,
            hash('sha256', $canonicalRequest),
        ]);

        $signature = hash_hmac('sha256', $stringToSign, $this->signingKey($date));
        $authorization = 'AWS4-HMAC-SHA256 Credential=' . $this->accessKeyId . '/' . $credentialScope
            . ', SignedHeaders=' . $signedHeaders
            . ', Signature=' . $signature;

        $headers = [
            'Authorization: ' . $authorization,
            'Content-Type: ' . $mimeType,
            'Host: ' . $host,
            'x-amz-content-sha256: ' . $payloadHash,
            'x-amz-date: ' . $amzDate,
        ];

        $handle = fopen($tmpName, 'rb');
        if ($handle === false) {
            throw new RuntimeException('No se pudo leer el archivo temporal para S3.');
        }

        $etag = null;
        $curl = curl_init($requestUrl);
        curl_setopt_array($curl, [
            CURLOPT_CUSTOMREQUEST => 'PUT',
            CURLOPT_UPLOAD => true,
            CURLOPT_INFILE => $handle,
            CURLOPT_INFILESIZE => filesize($tmpName),
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADERFUNCTION => function ($curl, string $header) use (&$etag): int {
                if (str_starts_with(strtolower($header), 'etag:')) {
                    $etag = trim(substr($header, 5), " \t\n\r\0\x0B\"");
                }
                return strlen($header);
            },
        ]);

        $response = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = curl_error($curl);
        curl_close($curl);
        fclose($handle);

        if ($response === false || $status < 200 || $status >= 300) {
            throw new RuntimeException('Error subiendo a S3: ' . ($error ?: (string) $response));
        }

        return new StoredFile(
            's3',
            $this->bucket,
            $objectKey,
            $etag,
            $this->objectUrl($this->publicEndpoint, $encodedKey),
            $mimeType,
            (int) filesize($tmpName),
            $payloadHash,
        );
    }

    private function objectUrl(string $baseEndpoint, string $encodedKey): string
    {
        $base = rtrim($baseEndpoint, '/');
        if ($this->usePathStyle) {
            return $base . '/' . rawurlencode($this->bucket) . '/' . $encodedKey;
        }

        $parts = parse_url($base);
        $scheme = $parts['scheme'] ?? 'https';
        $host = $parts['host'] ?? $base;
        $port = isset($parts['port']) ? ':' . $parts['port'] : '';
        return $scheme . '://' . $this->bucket . '.' . $host . $port . '/' . $encodedKey;
    }

    private function encodePath(string $path): string
    {
        return implode('/', array_map('rawurlencode', explode('/', ltrim($path, '/'))));
    }

    private function signingKey(string $date): string
    {
        $dateKey = hash_hmac('sha256', $date, 'AWS4' . $this->secretAccessKey, true);
        $dateRegionKey = hash_hmac('sha256', $this->region, $dateKey, true);
        $dateRegionServiceKey = hash_hmac('sha256', 's3', $dateRegionKey, true);
        return hash_hmac('sha256', 'aws4_request', $dateRegionServiceKey, true);
    }
}
