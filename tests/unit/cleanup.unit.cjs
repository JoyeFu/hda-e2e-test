const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

test(
  "harmony-acp cleanup limits termination to test samples",
  { skip: process.platform !== "win32" },
  () => {
    // Simulate process inventory and termination, never touch real user processes.
    const script = String.raw`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$sample=Join-Path $PWD 'artifacts\results\desktop\123\UI test\runtime\sample'
$legacy=Join-Path $env:TEMP 'suite-e2e-ScCcFW\sample'
$script:stopped=@{}
$created=Get-Date
function New-Agent($number,$cwd,$parent=100,$entry='harmony-acp') {
  [pscustomobject]@{ProcessId=$number;ParentProcessId=$parent;CreationDate=$created;
  CommandLine=('node "C:\plugin path\'+$entry+'\index.cjs" --server http://localhost --cwd "'+$cwd+'" --log')}
}
function Get-CimInstance {
  param($ClassName,$Filter)
  @(
    New-Agent 1 $sample 99
    New-Agent 2 $legacy
    New-Agent 3 $legacy 99
    New-Agent 4 'D:\work\real-project'
    New-Agent 5 $sample 100 'other'
    New-Agent 6 ($sample+'-other')
    New-Agent 7 (Join-Path $PWD 'artifacts\results\auth\work\case\runtime\sample')
    New-Agent 8 (Join-Path $PWD 'artifacts\recordings\456\case\runtime\sample')
  ) | Where-Object { !$stopped.ContainsKey($_.ProcessId) }
}
function Get-Process {
  param($Id,$ErrorAction)
  if ($Id -eq 100) {return}
  $obj=[pscustomobject]@{Id=$Id; ProcessName='node';StartTime=$created;HasExited=$false}
  $obj | Add-Member ScriptMethod WaitForExit {return $true}
  $obj
}
function Stop-Process {
  param($InputObject,$ErrorAction)
  $stopped[$InputObject.Id]=$true
  $InputObject.HasExited=$true
}
function Start-Sleep {param($Milliseconds)}
& .\cleanup.ps1 -Sample $sample
if (($stopped.Keys -join ',') -ne '1') {throw 'incorrect per-case scope'}
$script:stopped=@{}
& .\cleanup.ps1
if (($stopped.Keys | Sort-Object) -join ',' -ne '2,7,8') {throw 'incorrect orphan scope'}
`;
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      { cwd: path.resolve(__dirname, "../..") },
    );
  },
);
