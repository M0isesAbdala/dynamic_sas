import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete } from '../setup/helpers';
import { HELLO_SCRIPT } from '../setup/fixtures';

const PORT = 3002;

describe('POST /publishService/*', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200 with "Sucesso!" for valid JavaScript content', async () => {
        const res = await apiPost(server.baseUrl, '/publishService/pub-test-1.js', HELLO_SCRIPT, 'application/javascript');
        expect(res.status).toBe(200);
        expect(res.text).toBe('Sucesso!');
    });

    it('returns Content-Type text/plain on success', async () => {
        const res = await apiPost(server.baseUrl, '/publishService/pub-test-ct.js', HELLO_SCRIPT, 'application/javascript');
        expect(res.status).toBe(200);
        expect(res.contentType).toBe('text/plain');
    });

    it('overwrites an existing script', async () => {
        await apiPost(server.baseUrl, '/publishService/pub-overwrite.js', `console.log('v1');`, 'application/javascript');
        const res = await apiPost(server.baseUrl, '/publishService/pub-overwrite.js', `console.log('v2');`, 'application/javascript');
        expect(res.status).toBe(200);

        const get = await apiGet(server.baseUrl, '/service/pub-overwrite');
        expect(get.text).toContain('v2');
    });

    it('creates nested subdirectories', async () => {
        const res = await apiPost(
            server.baseUrl,
            '/publishService/a/b/c/nested.js',
            HELLO_SCRIPT,
            'application/javascript',
        );
        expect(res.status).toBe(200);

        const get = await apiGet(server.baseUrl, '/service/a/b/c/nested.js');
        expect(get.status).toBe(200);
    });

    it('auto-appends .js when the URL does not include it', async () => {
        await apiPost(server.baseUrl, '/publishService/no-ext', HELLO_SCRIPT, 'application/javascript');
        const get = await apiGet(server.baseUrl, '/service/no-ext');
        expect(get.status).toBe(200);
    });

    it('does not double-append .js when the URL already includes it', async () => {
        await apiPost(server.baseUrl, '/publishService/with-ext.js', HELLO_SCRIPT, 'application/javascript');
        const get = await apiGet(server.baseUrl, '/service/with-ext.js');
        expect(get.status).toBe(200);
        const wrong = await apiGet(server.baseUrl, '/service/with-ext.js.js');
        expect(wrong.status).toBe(404);
    });

    it('returns 400 when Content-Type header is missing', async () => {
        const res = await fetch(`${server.baseUrl}/publishService/pub-no-ct.js`, {
            method: 'POST',
            body: HELLO_SCRIPT,
        });
        expect(res.status).toBe(400);
        await res.text();
    });

    it('returns 400 when Content-Type is application/json', async () => {
        const res = await apiPost(server.baseUrl, '/publishService/pub-json-ct.js', HELLO_SCRIPT, 'application/json');
        expect(res.status).toBe(400);
    });

    it('returns 400 when Content-Type is text/plain', async () => {
        const res = await apiPost(server.baseUrl, '/publishService/pub-text-ct.js', HELLO_SCRIPT, 'text/plain');
        expect(res.status).toBe(400);
    });

    it('returns 405 for GET /publishService/test.js', async () => {
        const res = await apiGet(server.baseUrl, '/publishService/test.js');
        expect(res.status).toBe(405);
    });

    it('returns 405 for DELETE /publishService/test.js', async () => {
        const res = await apiDelete(server.baseUrl, '/publishService/test.js');
        expect(res.status).toBe(405);
    });
});
