export declare const CURRENT_VERSION = "1.5.0";
export declare const GITHUB_REPO = "IcecreamplayzYT/antigravity-rpc";
export declare const GITHUB_LATEST_RELEASE_API = "https://api.github.com/repos/IcecreamplayzYT/antigravity-rpc/releases/latest";
export interface UpdateCheckResult {
    hasUpdate: boolean;
    currentVersion: string;
    latestVersion: string;
    releaseUrl: string;
    exeUrl?: string;
    tgzUrl?: string;
}
export declare function normalizeVersion(v: string): string;
export declare function compareSemver(a: string, b: string): number;
export declare function checkForUpdate(currentVersion?: string): Promise<UpdateCheckResult>;
export declare function runCliUpgrade(checkOnly?: boolean): Promise<UpdateCheckResult>;
