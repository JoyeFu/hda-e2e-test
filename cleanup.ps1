param([string]$Sample)

$ErrorActionPreference = 'Stop'
$project = [regex]::Escape($PSScriptRoot)
$tempRoot = [regex]::Escape([IO.Path]::GetTempPath().TrimEnd('\'))
$projectSample = '^' + $project + '\\(?:(?:artifacts\\results\\desktop|artifacts\\recordings|test-results|record-results)\\\d+|artifacts\\results\\auth\\work|\.runtime\\auth\\results)\\[^\\]+\\runtime\\sample$'
$legacySample = '^' + $tempRoot + '\\suite-e2e-[a-z0-9]{6}\\sample$'

if ($Sample) {
    $Sample = [IO.Path]::GetFullPath($Sample)
    if ($Sample -notmatch $projectSample) { throw "Invalid test sample: $Sample" }
}

function Get-ResidualAgent {
    foreach ($proc in Get-CimInstance Win32_Process -Filter "Name='node.exe'") {
        $cmd = $proc.CommandLine -replace '/', '\'
        if ($cmd -notmatch '^\s*(?:"[^"]+"|\S+)\s+(?:"[^"]*\\harmony-acp\\index\.cjs"|\S*\\harmony-acp\\index\.cjs)(?:\s|$)') { continue }
        if ($cmd -notmatch '\s--cwd(?:\s+|=)(?:"(?<dir>[^"]+)"|(?<dir>\S+))(?:\s|$)') { continue }
        $dir = $Matches.dir
        if ($Sample) {
            # The fixture owns this exact sample and has already closed its workbench.
            if ($dir -ne $Sample) { continue }
        } else {
            # A sweep must not interrupt a different running test.
            if ($dir -notmatch $projectSample -and $dir -notmatch $legacySample) { continue }
            if (Get-Process -Id $proc.ParentProcessId -ErrorAction SilentlyContinue) { continue }
        }
        $proc
    }
}

# Re-query after the extension host exits. Never kill a process by name alone.
for ($attempt = 0; $attempt -lt 3; $attempt++) {
    $agents = @(Get-ResidualAgent)
    if (!$agents.Count -and $attempt -gt 0) { return }
    foreach ($agent in $agents) {
        $process = Get-Process -Id $agent.ProcessId -ErrorAction SilentlyContinue
        if (!$process -or $process.ProcessName -ne 'node') { continue }
        if ([Math]::Abs(($process.StartTime - $agent.CreationDate).TotalMilliseconds) -gt 1) { continue }
        try {
            Stop-Process -InputObject $process -ErrorAction Stop
            [void]$process.WaitForExit(1500)
            if ($process.HasExited) { Write-Output "Stopped test harmony-acp PID $($agent.ProcessId)" }
        } catch {
            if (!$process.HasExited -and $attempt -eq 2) { throw }
        }
    }
    Start-Sleep -Milliseconds 350
}
$remaining = @(Get-ResidualAgent)
if ($remaining.Count) { throw "Test harmony-acp still running: $($remaining.ProcessId -join ', ')" }
