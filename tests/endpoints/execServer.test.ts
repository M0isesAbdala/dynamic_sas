import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, publishScript } from '../setup/helpers';
import { customServer, HELLO_SCRIPT, LONG_RUNNING_SCRIPT } from '../setup/fixtures';

const PORT: number = 3006;
const CUSTOM_SERVER_PORT: number = 5000;

describe('GET /execServer/*', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'custom-server', customServer(CUSTOM_SERVER_PORT));
        await publishScript(server.baseUrl, 'exec-srv-hello', HELLO_SCRIPT);
        await publishScript(server.baseUrl, 'exec-srv-long', LONG_RUNNING_SCRIPT);
    });

    beforeEach(async () => {
        await apiGet(server.baseUrl, '/stopService');
        await new Promise((r) => setTimeout(r, 300));
    });

    afterAll(async () => {
        await apiGet(server.baseUrl, '/stopService');
        await server.stop();
    });

    it('returns 200', async () => {
        const res = await apiGet(server.baseUrl, '/execServer/custom-server');
        expect(res.status).toBe(200);
    });

    it('response body contains initial stdout output', async () => {
        const res = await apiGet(server.baseUrl, '/execServer/custom-server.js?timeout=1000');
        expect(res.status).toBe(200);
        expect(res.text).toContain('server on');
        const RESPONSE_CUSTOM_SERVER = await fetch(`http://localhost:${CUSTOM_SERVER_PORT}`, { method: 'GET' });
        const body = await RESPONSE_CUSTOM_SERVER.text();
        expect(RESPONSE_CUSTOM_SERVER.status).toBe(200);
        expect(body).toBe('test');
    });

    it('closes the HTTP response after the timeout ms', async () => {
        const timeoutMs = 400;
        const start = Date.now();
        const res = await apiGet(server.baseUrl, `/execServer/exec-srv-long.js?timeout=${timeoutMs}`);
        const elapsed = Date.now() - start;
        expect(res.status).toBe(200);
        expect(elapsed).toBeLessThan(10_000);
    });

    it('returns 404 when the script does not exist', async () => {
        const res = await apiGet(server.baseUrl, '/execServer/no-such-script.js?timeout=500');
        expect(res.status).toBe(404);
    });

    it('accepts a custom timeout parameter', async () => {
        const res = await apiGet(server.baseUrl, '/execServer/custom-server.js?timeout=500');
        expect(res.status).toBe(200);
    });

    it('returns 405 for POST /execServer/exec-srv-hello.js', async () => {
        const res = await apiPost(server.baseUrl, '/execServer/custom-server.js', '', 'text/plain');
        expect(res.status).toBe(405);
    });
});
