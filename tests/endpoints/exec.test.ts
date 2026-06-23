import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost } from '../setup/helpers';

const PORT = 3007;

// POST /exec uses a persistent shell: cmd.exe on Windows, bash -li on Linux.
// The body is newline-separated commands, executed sequentially.
// Each command output is flushed to the response when it completes.
// The `echo` command is used in tests because it works on both platforms.

describe('POST /exec', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200 for a valid text/plain request', async () => {
        const res = await apiPost(server.baseUrl, '/exec', 'echo hello', 'text/plain');
        expect(res.status).toBe(200);
    });

    it('returns Content-Type text/plain', async () => {
        const res = await apiPost(server.baseUrl, '/exec', 'echo hello', 'text/plain');
        expect(res.contentType).toBe('text/plain');
    });

    it('response body contains the command output', async () => {
        const res = await apiPost(server.baseUrl, '/exec', 'echo hello-exec', 'text/plain');
        expect(res.text).toContain('hello-exec');
    });

    it('executes a command that produces two lines of output', async () => {
        const body = process.platform === 'win32' ? 'echo first-cmd && echo second-cmd' : 'echo first-cmd\necho second-cmd';
        const res = await apiPost(server.baseUrl, '/exec', body, 'text/plain');
        expect(res.text).toContain('first-cmd');
        expect(res.text).toContain('second-cmd');
        expect(res.text.indexOf('first-cmd')).toBeLessThan(res.text.indexOf('second-cmd'));
    });

    it('returns 400 when Content-Type header is missing', async () => {
        const res = await fetch(`${server.baseUrl}/exec`, {
            method: 'POST',
            body: 'echo hello',
        });
        expect(res.status).toBe(400);
        await res.text();
    });

    it('returns 400 when Content-Type is application/json', async () => {
        const res = await apiPost(server.baseUrl, '/exec', 'echo hello', 'application/json');
        expect(res.status).toBe(400);
    });

    it('returns 400 when Content-Type is application/javascript', async () => {
        const res = await apiPost(server.baseUrl, '/exec', 'echo hello', 'application/javascript');
        expect(res.status).toBe(400);
    });

    it('returns 405 for GET /exec', async () => {
        const res = await apiGet(server.baseUrl, '/exec');
        expect(res.status).toBe(405);
    });
});
