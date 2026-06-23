import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete, publishScript } from '../setup/helpers';
import { HELLO_SCRIPT } from '../setup/fixtures';

const PORT = 3004;

describe('GET /service/*', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'svc-read-test', HELLO_SCRIPT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200 for an existing script (URL includes .js)', async () => {
        const res = await apiGet(server.baseUrl, `/service/svc-read-test`);
        expect(res.status).toBe(200);
    });

    it('returns Content-Type application/javascript', async () => {
        const res = await apiGet(server.baseUrl, `/service/svc-read-test`);
        expect(res.contentType).toBe('application/javascript');
    });

    it('response body matches the published script content', async () => {
        const res = await apiGet(server.baseUrl, `/service/svc-read-test`);
        expect(res.text).toBe(HELLO_SCRIPT);
    });

    it('returns 404 for a script that does not exist', async () => {
        const res = await apiGet(server.baseUrl, '/service/no-such-script.js');
        expect(res.status).toBe(404);
    });

    it('returns 200 when the URL omits the .js extension (getFileService auto-append)', async () => {
        const res = await apiGet(server.baseUrl, '/service/svc-read-test');
        expect(res.status).toBe(200);
    });

    it('returns 405 for POST /service/svc-read-test.js', async () => {
        const res = await apiPost(server.baseUrl, `/service/svc-read-test`, '', 'text/plain');
        expect(res.status).toBe(405);
    });

    it('returns 405 for DELETE /service/svc-read-test.js', async () => {
        const res = await apiDelete(server.baseUrl, `/service/svc-read-test`);
        expect(res.status).toBe(405);
    });
});
