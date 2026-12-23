# =============================================================================
# RosterSport — Generador Seguro de apps/api/.env (Windows PowerShell)
# =============================================================================
# Genera secretos JWT criptográficamente seguros y solicita la contraseña
# de PostgreSQL del usuario "Hache" de forma oculta (nunca la guarda en logs).
# =============================================================================

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$apiDir = Split-Path -Parent $scriptDir
$envPath = Join-Path $apiDir ".env"

Write-Host "=== Configuración de entorno RosterSport (apps/api/.env) ===" -ForegroundColor Cyan
Write-Host "Servidor PostgreSQL: localhost:5432 | Base de datos: torneos_deportivos"

$pgUser = Read-Host "Usuario de PostgreSQL [Hache]"
if ([string]::IsNullOrWhiteSpace($pgUser)) {
    $pgUser = "Hache"
}

$securePwd = Read-Host "Contraseña de PostgreSQL para '$pgUser' (entrada oculta)" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePwd)
try {
    $plainPwd = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if ([string]::IsNullOrWhiteSpace($plainPwd)) {
    Write-Error "La contraseña no puede estar vacía."
    exit 1
}

function New-RandomSecret([int]$bytesLen = 48) {
    $bytes = New-Object byte[] $bytesLen
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    } finally {
        $rng.Dispose()
    }
    return [Convert]::ToBase64String($bytes) -replace '\+', '-' -replace '/', '_' -replace '=', ''
}

$encodedUser = [System.Uri]::EscapeDataString($pgUser)
$encodedPwd = [System.Uri]::EscapeDataString($plainPwd)
$jwtAccess = New-RandomSecret 48
$jwtRefresh = New-RandomSecret 48

$envContent = @"
NODE_ENV=development
PORT=4001
APP_BRAND_NAME="RosterSport"
DATABASE_URL="postgresql://${encodedUser}:${encodedPwd}@localhost:5432/torneos_deportivos?schema=public"
JWT_ACCESS_SECRET="${jwtAccess}"
JWT_REFRESH_SECRET="${jwtRefresh}"
STORAGE_DRIVER="local"
UPLOAD_STORAGE_DIR="./storage_privado"
MERCADOPAGO_ENABLED=false
MERCADOPAGO_ACCESS_TOKEN=""
MERCADOPAGO_WEBHOOK_SECRET=""
CORS_ORIGIN="http://localhost:5173"
"@

# Limpiar referencia en memoria
$plainPwd = $null
$encodedPwd = $null

$utf8NoBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($envPath, $envContent, $utf8NoBom)

Write-Host "Archivo creado correctamente en: $envPath" -ForegroundColor Green
Write-Host "Nota: apps/api/.env está excluido en .gitignore y nunca se imprime la contraseña." -ForegroundColor DarkGray
