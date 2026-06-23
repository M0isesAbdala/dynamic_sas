import { spawn, type ChildProcess } from 'child_process';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { fileURLToPath } from 'url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SERVER_ENTRY = path.join(PROJECT_ROOT, 'src/index.ts');

export type TestServer = {
    baseUrl: string;
    appsDir: string;
    stop: () => Promise<void>;
};

export async function startTestServer(port: number): Promise<TestServer> {
    const appsDir = fs.mkdtempSync(path.join(os.tmpdir(), `sas-test-${port}-`));
    const scheduleFile = path.join(appsDir, 'schedule.json');

    const proc: ChildProcess = spawn('bun', ['run', SERVER_ENTRY], {
        env: {
            ...process.env,
            PORT: String(port),
            APPS_DIR: appsDir,
            SCHEDULE_FILE: scheduleFile,
        },
        cwd: PROJECT_ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: false,
    });

    proc.stdout?.resume();
    proc.stderr?.resume();

    const baseUrl = `http://localhost:${port}`;
    await waitForServer(baseUrl);

    return {
        baseUrl,
        appsDir,
        stop: () =>
            new Promise<void>((resolve) => {
                let resolved = false;
                const done = () => {
                    if (!resolved) {
                        resolved = true;
                        try { fs.rmSync(appsDir, { recursive: true, force: true }); } catch {}
                        resolve();
                    }
                };
                proc.on('close', done);
                proc.kill('SIGINT');
                setTimeout(() => {
                    try { proc.kill('SIGKILL'); } catch {}
                    done();
                }, 3000);
            }),
    };
}

async function waitForServer(baseUrl: string, maxWait = 12_000): Promise<void> {
    const deadline = Date.now() + maxWait;
    let lastErr: unknown;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(500) });
            if (res.ok) return;
        } catch (err) {
            lastErr = err;
        }
        await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`Server at ${baseUrl} did not become ready within ${maxWait}ms. Last: ${lastErr}`);
}
