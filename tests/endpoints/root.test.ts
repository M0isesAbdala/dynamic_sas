import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, parseJson } from '../setup/helpers';

const PORT = 3001;

describe('GET /', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns HTTP 200', async () => {
        const res = await apiGet(server.baseUrl, '/');
        expect(res.status).toBe(200);
    });

    it('returns Content-Type application/json', async () => {
        const res = await apiGet(server.baseUrl, '/');
        expect(res.contentType).toBe('application/json');
    });

    it('returns a JSON array', async () => {
        const res = await apiGet(server.baseUrl, '/');
        const body = parseJson<unknown[]>(res);
        expect(Array.isArray(body)).toBe(true);
    });

    it('each entry has path and description string fields', async () => {
        const res = await apiGet(server.baseUrl, '/');
        const routes = parseJson<{ path: string; description: string }[]>(res);
        expect(routes.length).toBeGreaterThan(0);
        for (const route of routes) {
            expect(typeof route.path).toBe('string');
            expect(typeof route.description).toBe('string');
        }
    });

    it('includes all registered route paths', async () => {
        const res = await apiGet(server.baseUrl, '/');
        const routes = parseJson<{ path: string }[]>(res);
        const paths = routes.map((r) => r.path);

        const expected = [
            '/',
            '/execService',
            '/execServer',
            '/exec',
            '/listServices',
            '/service',
            '/stopService',
            '/removeService',
            '/publishService',
            '/schedule',
            '/exampleSchedule',
            '/cleanSchedule',
            '/listSchedule',
        ];
        for (const p of expected) {
            expect(paths).toContain(p);
        }
    });

    it('returns 405 for POST /', async () => {
        const res = await apiPost(server.baseUrl, '/', '', 'text/plain');
        expect(res.status).toBe(405);
    });

    it('returns 404 for unknown routes', async () => {
        const res = await apiGet(server.baseUrl, '/does-not-exist');
        expect(res.status).toBe(404);
    });
});
