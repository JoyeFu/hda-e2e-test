const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

function candidates(env, local) {
  const explicit = env.CODE_EXE?.trim().replace(/^"(.*)"$/, "$1");
  if (explicit) return [path.resolve(explicit)];
  const paths = [];
  for (const entry of (env.PATH || env.Path || "").split(path.delimiter)) {
    const dir = entry.trim().replace(/^"(.*)"$/, "$1");
    if (!path.isAbsolute(dir)) continue;
    if (
      path.basename(dir).toLowerCase() === "bin" &&
      fs.existsSync(path.join(dir, "code.cmd"))
    )
      paths.push(path.resolve(dir, "..", "Code.exe"));
    paths.push(path.join(dir, "Code.exe"));
  }
  if (env.LOCALAPPDATA)
    paths.push(
      path.join(env.LOCALAPPDATA, "Programs", "Microsoft VS Code", "Code.exe"),
    );
  for (const base of [env.ProgramFiles, env["ProgramFiles(x86)"]])
    if (base) paths.push(path.join(base, "Microsoft VS Code", "Code.exe"));
  paths.push(local);
  return [...new Set(paths)];
}

function resolveCode(
  env = process.env,
  local = path.resolve(__dirname, "../.runtime/portable/Code.exe"),
) {
  const files = candidates(env, local).filter((f) =>
    fs.statSync(f, { throwIfNoEntry: false })?.isFile(),
  );
  const explicit = !!env.CODE_EXE?.trim();
  if (explicit && !files.length)
    throw Error(
      "CODE_EXE 指向无效文件：" +
        env.CODE_EXE +
        "。请修正路径或在 PowerShell 执行 Remove-Item Env:CODE_EXE 恢复自动发现。",
    );
  const script = String.raw`
 $env:PSModulePath = Join-Path $PSHOME 'Modules'
 [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
 $paths = @(ConvertFrom-Json -InputObject $env:SUITE_CODE_PATHS)
 if (!$env:SUITE_EXPLICIT) {
   foreach ($key in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\Code.exe','HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\Code.exe') {
     if (Test-Path -LiteralPath $key) { $paths += (Get-Item -LiteralPath $key).GetValue('') }
   }
 }
 foreach ($file in ($paths | Select-Object -Unique)) {
   if (!$file -or !(Test-Path -LiteralPath $file -PathType Leaf)) { continue }
   $info = (Get-Item -LiteralPath $file).VersionInfo
   if ($info.ProductName -ne 'Visual Studio Code') { continue }
   if (!$env:SUITE_EXPLICIT) {
     $sig = Get-AuthenticodeSignature -LiteralPath $file
     if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') { continue }
   }
   @{exe=$file;version=$info.ProductVersion} | ConvertTo-Json -Compress
   break
 }`;
  const out = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout: 30000,
      env: {
        ...process.env,
        SUITE_CODE_PATHS: JSON.stringify(files),
        SUITE_EXPLICIT: explicit ? "1" : "",
      },
    },
  ).trim();
  if (!out)
    throw Error(
      explicit
        ? "CODE_EXE 不是有效的 Visual Studio Code 程序：" + env.CODE_EXE
        : "未找到签名有效的 VS Code。请安装 VS Code，或在 PowerShell 设置 $env:CODE_EXE 为可信的 Code.exe 完整路径。",
    );
  return JSON.parse(out);
}
function prepareCode() {
  const { exe, version } = resolveCode();
  process.env.CODE_EXE = exe;
  process.env.SUITE_VSCODE_VERSION = version;
  console.log("VS Code", version, exe);
}
module.exports = { resolveCode, prepareCode, candidates };
if (require.main === module) {
  try {
    prepareCode();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
