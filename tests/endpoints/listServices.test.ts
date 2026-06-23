import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, publishScript, parseJson } from '../setup/helpers';
import { HELLO_SCRIPT } from '../setup/fixtures';

const PORT = 3003;

describe('GET /listServices', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200', async () => {
        const res = await apiGet(server.baseUrl, '/listServices');
        expect(res.status).toBe(200);
    });

    it('returns Content-Type application/json', async () => {
        const res = await apiGet(server.baseUrl, '/listServices');
        expect(res.contentType).toBe('application/json');
    });

    it('returns an empty array when no scripts exist', async () => {
        const res = await apiGet(server.baseUrl, '/listServices');
        const list = parseJson<unknown[]>(res);
        expect(Array.isArray(list)).toBe(true);
        expect(list.length).toBe(0);
    });

    it('returns an array containing published scripts', async () => {
        await publishScript(server.baseUrl, 'list-test-a', HELLO_SCRIPT);
        await publishScript(server.baseUrl, 'list-test-b', HELLO_SCRIPT);

        const res = await apiGet(server.baseUrl, '/listServices');
        const list = parseJson<{ path: string; name: string }[]>(res);

        const names = list.map((e) => e.name);
        expect(names).toContain('list-test-a.js');
        expect(names).toContain('list-test-b.js');
    });

    it('each entry has a path and name field', async () => {
        await publishScript(server.baseUrl, 'list-fields', HELLO_SCRIPT);

        const res = await apiGet(server.baseUrl, '/listServices');
        const list = parseJson<{ path: string; name: string }[]>(res);

        const entry = list.find((e) => e.name === 'list-fields.js');
        expect(entry).toBeDefined();
        expect(typeof entry!.path).toBe('string');
        expect(typeof entry!.name).toBe('string');
    });

    it('returns 405 for POST /listServices', async () => {
        const res = await apiPost(server.baseUrl, '/listServices', '', 'text/plain');
        expect(res.status).toBe(405);
    });
});
