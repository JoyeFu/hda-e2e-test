param([Parameter(Mandatory=$true)][string]$Sample)
$full = [IO.Path]::GetFullPath($Sample)
if (!$full.StartsWith("$PSScriptRoot\",[StringComparison]::OrdinalIgnoreCase) -or !$full.EndsWith('\runtime\sample')) {throw 'Invalid sample path'}
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
 $_.CommandLine -match 'harmony-acp[\\/]index\.cjs' -and $_.CommandLine -match ('(?i)--cwd\s+"?'+[regex]::Escape($full)+'"?(\s|$)')
} | ForEach-Object {Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue}
