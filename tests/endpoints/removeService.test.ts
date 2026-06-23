import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete, publishScript } from '../setup/helpers';
import { HELLO_SCRIPT } from '../setup/fixtures';

const PORT = 3009;

describe('DELETE /removeService/* (known routing bug)', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'rm-target', HELLO_SCRIPT);
        await publishScript(server.baseUrl, 'rm-nodelete', HELLO_SCRIPT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200', async () => {
        const res = await apiDelete(server.baseUrl, '/removeService/rm-target.js');
        expect(res.status).toBe(200);
    });

    it('returns the stopService message', async () => {
        const res = await apiDelete(server.baseUrl, '/removeService/rm-target.js');
        expect(res.text).toBe('Finalizou o serviço!');
    });

    it('returns "Todos os serviços foram finalizados!" when called without a sub-path', async () => {
        const res = await apiDelete(server.baseUrl, '/removeService');
        expect(res.status).toBe(200);
        expect(res.text).toBe('Todos os serviços foram finalizados!');
    });

    it('returns 405 for GET /removeService/rm-target.js', async () => {
        const res = await apiGet(server.baseUrl, '/removeService/rm-target.js');
        expect(res.status).toBe(405);
    });

    it('returns 405 for POST /removeService/rm-target.js', async () => {
        const res = await apiPost(server.baseUrl, '/removeService/rm-target.js', '', 'text/plain');
        expect(res.status).toBe(405);
    });
});
