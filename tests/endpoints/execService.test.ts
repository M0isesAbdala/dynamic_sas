import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, publishScript } from '../setup/helpers';
import { HELLO_SCRIPT, MULTI_LINE_SCRIPT, LONG_RUNNING_SCRIPT } from '../setup/fixtures';

const PORT = 3005;

describe('GET /execService/*', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'exec-svc-hello', HELLO_SCRIPT);
        await publishScript(server.baseUrl, 'exec-svc-multi', MULTI_LINE_SCRIPT);
        await publishScript(server.baseUrl, 'exec-svc-long', LONG_RUNNING_SCRIPT);
    });

    beforeEach(async () => {
        await apiGet(server.baseUrl, '/stopService');
        await new Promise((r) => setTimeout(r, 150));
    });

    afterAll(async () => {
        await apiGet(server.baseUrl, '/stopService');
        await server.stop();
    });

    it('returns 200 for a script that exits cleanly', async () => {
        const res = await apiGet(server.baseUrl, '/execService/exec-svc-hello.js?timeout=3000');
        expect(res.status).toBe(200);
    });

    it('response body contains the script stdout output', async () => {
        const res = await apiGet(server.baseUrl, '/execService/exec-svc-hello.js?timeout=3000');
        expect(res.text).toContain('hello-from-sas');
    });

    it('streams multiple lines of stdout', async () => {
        const res = await apiGet(server.baseUrl, '/execService/exec-svc-multi.js?timeout=3000');
        expect(res.text).toContain('line-one');
        expect(res.text).toContain('line-two');
    });

    it('returns 404 when the script file does not exist', async () => {
        const res = await apiGet(server.baseUrl, '/execService/no-such-script.js?timeout=500');
        expect(res.status).toBe(404);
    });

    it('returns 404 for a deeply nested path that does not exist', async () => {
        const res = await apiGet(server.baseUrl, '/execService/a/b/c/missing.js?timeout=500');
        expect(res.status).toBe(404);
    });

    it('accepts a custom timeout and terminates the process', async () => {
        const start = Date.now();
        const res = await apiGet(server.baseUrl, '/execService/exec-svc-long.js?timeout=300');
        const elapsed = Date.now() - start;
        expect(res.status).toBe(200);
        expect(elapsed).toBeLessThan(4000);
    });

    it('uses 1000ms default timeout when timeout param is absent', async () => {
        const start = Date.now();
        await apiGet(server.baseUrl, '/execService/exec-svc-long.js');
        const elapsed = Date.now() - start;
        expect(elapsed).toBeLessThan(5000);
    });

    it('ignores a non-numeric timeout value and uses the default', async () => {
        const res = await apiGet(server.baseUrl, '/execService/exec-svc-hello.js?timeout=abc');
        expect(res.status).toBe(200);
    });

    it('returns 405 for POST /execService/exec-svc-hello.js', async () => {
        const res = await apiPost(server.baseUrl, '/execService/exec-svc-hello.js', '', 'text/plain');
        expect(res.status).toBe(405);
    });
});
