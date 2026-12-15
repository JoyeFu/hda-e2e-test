$env:PSModulePath = Join-Path $PSHOME "Modules"
$ErrorActionPreference = 'Stop'
$file=Join-Path $env:LOCALAPPDATA 'HarmonySuiteE2E\login.xml'
New-Item -ItemType Directory -Force -Path (Split-Path $file)|Out-Null
$user=Read-Host 'Huawei TEST account (single user)'
if([string]::IsNullOrWhiteSpace($user)){throw 'Account required'}
$secret=Read-Host 'Test account password' -AsSecureString
if(!$secret.Length){throw 'Password required'}
[PSCredential]::new($user.Trim(),$secret) | Export-Clixml -LiteralPath $file
Write-Host 'Saved for this Windows user. Run npm run test:authenticated'

