import { spawn } from 'node:child_process';
import fs from 'node:fs';
/**
 * Spawns the RPC daemon completely detached from the caller's process/job pipes
 * so shell tasks and lifecycle hooks exit immediately without hanging.
 */
export function spawnDaemonDetached(cliScriptPath) {
    if (!fs.existsSync(cliScriptPath))
        return;
    if (process.platform === 'win32') {
        const escapedNode = process.execPath.replace(/'/g, "''");
        const escapedCli = cliScriptPath.replace(/'/g, "''");
        const psCmd = `Start-Process -WindowStyle Hidden -FilePath '${escapedNode}' -ArgumentList @('''${escapedCli}''', 'daemon')`;
        const launcher = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psCmd], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
        });
        launcher.unref();
        return;
    }
    const child = spawn(process.execPath, [cliScriptPath, 'daemon'], {
        detached: true,
        stdio: 'ignore',
    });
    child.unref();
}
