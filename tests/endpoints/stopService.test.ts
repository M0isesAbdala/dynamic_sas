import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete, publishScript } from '../setup/helpers';
import { LONG_RUNNING_SCRIPT } from '../setup/fixtures';

const PORT = 3008;

describe('GET /stopService', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'stop-daemon', LONG_RUNNING_SCRIPT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200 when stopping all services (none running)', async () => {
        const res = await apiGet(server.baseUrl, '/stopService');
        expect(res.status).toBe(200);
    });

    it('returns "Todos os serviços foram finalizados!" when called without a sub-path', async () => {
        const res = await apiGet(server.baseUrl, '/stopService');
        expect(res.text).toBe('Todos os serviços foram finalizados!');
    });

    it('returns Content-Type text/plain', async () => {
        const res = await apiGet(server.baseUrl, '/stopService');
        expect(res.contentType).toBe('text/plain');
    });

    it('returns 200 when stopping a specific service path (not running)', async () => {
        const res = await apiGet(server.baseUrl, '/stopService/stop-daemon.js');
        expect(res.status).toBe(200);
    });

    it('returns "Finalizou o serviço!" when called with a sub-path', async () => {
        const res = await apiGet(server.baseUrl, '/stopService/stop-daemon.js');
        expect(res.text).toBe('Finalizou o serviço!');
    });

    it('stops a running process and returns 200', async () => {
        await apiGet(server.baseUrl, '/execServer/stop-daemon.js?timeout=300');
        const res = await apiGet(server.baseUrl, '/stopService/stop-daemon.js');
        expect(res.status).toBe(200);
        expect(res.text).toBe('Finalizou o serviço!');
    });

    it('stops all running services', async () => {
        await apiGet(server.baseUrl, '/execServer/stop-daemon.js?timeout=300');
        const res = await apiGet(server.baseUrl, '/stopService');
        expect(res.status).toBe(200);
        expect(res.text).toBe('Todos os serviços foram finalizados!');
    });

    it('returns 405 for POST /stopService', async () => {
        const res = await apiPost(server.baseUrl, '/stopService', '', 'text/plain');
        expect(res.status).toBe(405);
    });

    it('returns 405 for DELETE /stopService', async () => {
        const res = await apiDelete(server.baseUrl, '/stopService');
        expect(res.status).toBe(405);
    });
});
