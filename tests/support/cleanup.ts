import { execFileSync } from "node:child_process";
import path from "node:path";

export function cleanupAgents(sample?: string) {
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      path.resolve(__dirname, "../../cleanup.ps1"),
      ...(sample ? ["-Sample", sample] : []),
    ],
    { timeout: 20000, windowsHide: true, stdio: "inherit" },
  );
}

export default function globalTeardown() {
  cleanupAgents();
}
