import { execFileSync } from 'node:child_process';
export const CURRENT_VERSION = '1.5.1';
export const GITHUB_REPO = 'IcecreamplayzYT/antigravity-rpc';
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export function normalizeVersion(v) {
    return v.trim().replace(/^v/i, '');
}
export function compareSemver(a, b) {
    const pa = normalizeVersion(a)
        .split('.')
        .map((n) => parseInt(n, 10) || 0);
    const pb = normalizeVersion(b)
        .split('.')
        .map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
        const da = pa[i] || 0;
        const db = pb[i] || 0;
        if (da > db)
            return 1;
        if (da < db)
            return -1;
    }
    return 0;
}
export async function checkForUpdate(currentVersion = CURRENT_VERSION) {
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
        headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `antigrav-rpc/${currentVersion}`,
        },
    });
    if (!res.ok) {
        throw new Error(`GitHub release check failed (HTTP ${res.status})`);
    }
    const release = (await res.json());
    const latestVersion = normalizeVersion(release.tag_name || currentVersion);
    const assets = release.assets || [];
    const exeAsset = assets.find((a) => a.name?.toLowerCase().endsWith('.exe'));
    const tgzAsset = assets.find((a) => a.name?.toLowerCase().endsWith('.tgz'));
    return {
        hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
        currentVersion: normalizeVersion(currentVersion),
        latestVersion,
        releaseUrl: release.html_url || `https://github.com/${GITHUB_REPO}/releases`,
        exeUrl: exeAsset?.browser_download_url,
        tgzUrl: tgzAsset?.browser_download_url,
    };
}
export async function runCliUpgrade(checkOnly = false) {
    const info = await checkForUpdate();
    if (checkOnly || !info.hasUpdate) {
        return info;
    }
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const target = info.tgzUrl || 'antigrav-rpc@latest';
    try {
        execFileSync(npmCmd, ['install', '-g', 'antigrav-rpc@latest'], {
            stdio: 'inherit',
        });
    }
    catch {
        if (info.tgzUrl) {
            execFileSync(npmCmd, ['install', '-g', target], {
                stdio: 'inherit',
            });
        }
        else {
            throw new Error('Auto-update via npm failed. Download manually from ' + info.releaseUrl);
        }
    }
    return info;
}
