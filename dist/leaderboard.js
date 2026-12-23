import http from 'node:http';
import { spawn } from 'node:child_process';
import { loadConfig, loadState, saveConfig } from './state.js';
import { scanAntigravityHistory } from './scanner.js';
export const OAUTH_PORT = 48291;
export const OAUTH_REDIRECT_URI = `http://127.0.0.1:${OAUTH_PORT}/callback`;
export const LEADERBOARD_API_URL = 'https://epophbfakokezttltugg.supabase.co/functions/v1/leaderboard-sync';
function openBrowserUrl(url) {
    try {
        if (process.platform === 'win32') {
            // Single-quoted PowerShell Start-Process never splits on '&' and works reliably on Windows 11
            const safeUrl = url.replace(/'/g, "''");
            spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', `Start-Process '${safeUrl}'`], {
                detached: true,
                stdio: 'ignore',
                windowsHide: true,
            }).unref();
        }
        else if (process.platform === 'darwin') {
            spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
        }
        else {
            spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
        }
    }
    catch {
        // Fallback: user can open printed URL manually
    }
}
const CALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>antigrav-rpc | Discord Login</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    background: #0d1117;
    color: #e6edf3;
    font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }
  .card {
    width: 100%;
    max-width: 420px;
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 12px;
    padding: 28px;
    text-align: center;
  }
  .logo {
    width: 48px;
    height: 48px;
    margin: 0 auto 16px;
    border-radius: 10px;
    background: #0d1117;
    border: 1px solid #30363d;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 800;
    font-size: 20px;
    color: #38bdf8;
  }
  h1 { font-size: 18px; font-weight: 700; margin-bottom: 8px; }
  p { font-size: 14px; color: #8b949e; line-height: 1.5; }
  .user {
    margin-top: 18px;
    padding: 12px;
    background: #0d1117;
    border: 1px solid #30363d;
    border-radius: 8px;
    display: none;
    align-items: center;
    gap: 12px;
    text-align: left;
  }
  .user img { width: 40px; height: 40px; border-radius: 50%; }
  .user .name { font-weight: 600; font-size: 14px; color: #e6edf3; }
  .user .handle { font-size: 12px; color: #8b949e; }
  .ok { color: #34d399; }
  .err { color: #f87171; }
  .btn {
    display: inline-block;
    margin-top: 18px;
    padding: 9px 16px;
    background: #38bdf8;
    color: #0d1117;
    font-weight: 700;
    font-size: 13px;
    border-radius: 8px;
    text-decoration: none;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="logo">&gt;_</div>
    <h1 id="title">Connecting your Discord account...</h1>
    <p id="msg">Finishing leaderboard registration on localhost.</p>
    <div class="user" id="userBox">
      <img id="avatar" alt="" />
      <div>
        <div class="name" id="displayName"></div>
        <div class="handle" id="handle"></div>
      </div>
    </div>
    <a id="dashLink" class="btn" href="https://icecreamplayzyt.github.io/antigravity-rpc/#leaderboard" style="display:none">View Leaderboard</a>
  </div>
<script>
(async () => {
  const title = document.getElementById('title');
  const msg = document.getElementById('msg');
  const userBox = document.getElementById('userBox');
  const dashLink = document.getElementById('dashLink');
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const accessToken = hash.get('access_token');
  const err = hash.get('error') || query.get('error');

  if (err) {
    title.textContent = 'Login cancelled';
    title.className = 'err';
    msg.textContent = 'Discord returned: ' + err + '. You can close this tab.';
    fetch('/cancel', { method: 'POST' }).catch(() => {});
    return;
  }

  if (!accessToken) {
    title.textContent = 'No access token received';
    title.className = 'err';
    msg.textContent = 'Try running antigrav-rpc login again.';
    return;
  }

  try {
    const res = await fetch('/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Registration failed');
    }
    title.textContent = 'Joined the Leaderboard!';
    title.className = 'ok';
    msg.textContent = 'Your weekly tokens and session time will sync automatically. You can close this tab.';
    document.getElementById('avatar').src = data.user.avatarUrl;
    document.getElementById('displayName').textContent = data.user.displayName;
    document.getElementById('handle').textContent = '@' + data.user.username;
    userBox.style.display = 'flex';
    dashLink.style.display = 'inline-block';
  } catch (e) {
    title.textContent = 'Could not register';
    title.className = 'err';
    msg.textContent = e.message || 'Unknown error';
  }
})();
</script>
</body>
</html>`;
export async function loginToLeaderboard(opts) {
    const config = loadConfig();
    const openBrowser = opts?.openBrowser !== false;
    const timeoutMs = opts?.timeoutMs ?? 180_000;
    const authorizeUrl = `https://discord.com/oauth2/authorize` +
        `?client_id=${encodeURIComponent(config.clientId)}` +
        `&response_type=token` +
        `&redirect_uri=${encodeURIComponent(OAUTH_REDIRECT_URI)}` +
        `&scope=identify`;
    return new Promise((resolve) => {
        let settled = false;
        let timer = null;
        const finish = (result) => {
            if (settled)
                return;
            settled = true;
            if (timer)
                clearTimeout(timer);
            setTimeout(() => {
                try {
                    server.close();
                }
                catch {
                    // ignore
                }
            }, 300);
            resolve(result);
        };
        const server = http.createServer(async (req, res) => {
            const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${OAUTH_PORT}`);
            if (req.method === 'GET' && reqUrl.pathname === '/callback') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(CALLBACK_HTML);
                return;
            }
            if (req.method === 'POST' && reqUrl.pathname === '/cancel') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: true }));
                finish({ ok: false, error: 'Discord login was cancelled.' });
                return;
            }
            if (req.method === 'POST' && reqUrl.pathname === '/token') {
                let rawBody = '';
                req.on('data', (chunk) => {
                    rawBody += String(chunk);
                    if (rawBody.length > 16_384)
                        req.destroy();
                });
                req.on('end', async () => {
                    try {
                        const parsed = JSON.parse(rawBody || '{}');
                        if (!parsed.accessToken) {
                            res.writeHead(400, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ ok: false, error: 'Missing accessToken' }));
                            return;
                        }
                        const scanned = scanAntigravityHistory();
                        const state = loadState();
                        const registerRes = await fetch(LEADERBOARD_API_URL, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                action: 'register',
                                discordAccessToken: parsed.accessToken,
                                weeklyTokens: scanned.weeklyTokens,
                                totalSeconds: scanned.totalActiveSeconds,
                                currentModel: scanned.latestModel || state.model,
                                currentState: state.state,
                            }),
                        });
                        const data = (await registerRes.json());
                        if (!registerRes.ok || !data.ok || !data.syncToken || !data.user) {
                            const errMsg = data.error || `HTTP ${registerRes.status}`;
                            res.writeHead(502, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ ok: false, error: errMsg }));
                            finish({ ok: false, error: errMsg });
                            return;
                        }
                        const profile = {
                            discordId: data.user.discordId,
                            username: data.user.username,
                            displayName: data.user.displayName,
                            avatarUrl: data.user.avatarUrl,
                            syncToken: data.syncToken,
                            joinedAt: Date.now(),
                        };
                        saveConfig({ leaderboard: profile });
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ ok: true, user: data.user }));
                        finish({ ok: true, profile });
                    }
                    catch (err) {
                        const errMsg = err instanceof Error ? err.message : String(err);
                        res.writeHead(500, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ ok: false, error: errMsg }));
                        finish({ ok: false, error: errMsg });
                    }
                });
                return;
            }
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('Not found');
        });
        server.on('error', (err) => {
            finish({
                ok: false,
                error: `Could not start temporary localhost server on port ${OAUTH_PORT}: ${err.message}`,
            });
        });
        server.listen(OAUTH_PORT, '127.0.0.1', () => {
            timer = setTimeout(() => {
                finish({ ok: false, error: 'Timed out waiting for Discord login (3 minutes).' });
            }, timeoutMs);
            console.log(`Temporary Discord login server listening at ${OAUTH_REDIRECT_URI}`);
            console.log(`Opening Discord login in your browser...`);
            console.log(`If it did not open, visit:\n  ${authorizeUrl}\n`);
            if (openBrowser) {
                openBrowserUrl(authorizeUrl);
            }
        });
    });
}
export async function syncLeaderboardStats(weeklyTokens, totalSeconds, state) {
    const config = loadConfig();
    const profile = config.leaderboard;
    if (!profile?.discordId || !profile?.syncToken)
        return false;
    try {
        const res = await fetch(LEADERBOARD_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'sync',
                discordId: profile.discordId,
                syncToken: profile.syncToken,
                weeklyTokens,
                totalSeconds,
                currentModel: state.model,
                currentState: state.state,
            }),
        });
        return res.ok;
    }
    catch {
        return false;
    }
}
export async function logoutFromLeaderboard() {
    const config = loadConfig();
    const profile = config.leaderboard;
    if (!profile?.discordId) {
        return { ok: true, message: 'Not currently registered on the leaderboard.' };
    }
    try {
        await fetch(LEADERBOARD_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'leave',
                discordId: profile.discordId,
                syncToken: profile.syncToken,
            }),
        });
    }
    catch {
        // Still remove local credentials even if offline
    }
    saveConfig({ leaderboard: undefined });
    return { ok: true, message: `Removed @${profile.username} from the leaderboard.` };
}
