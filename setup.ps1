$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.runtime'
$portable = Join-Path $runtime 'portable'
$zip = Join-Path $runtime 'stable.zip'
New-Item -ItemType Directory -Force $runtime | Out-Null
if (!(Test-Path "$portable\Code.exe")) {
    Invoke-WebRequest 'https://update.code.visualstudio.com/1.149.0/win32-x64-archive/stable' -OutFile $zip
    Expand-Archive -LiteralPath $zip -DestinationPath $portable
}
$sig = Get-AuthenticodeSignature "$portable\Code.exe"
if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'Microsoft Corporation') { throw 'Invalid VS Code signature' }
Write-Output "VS Code ready in $portable"
