import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, parseJson } from '../setup/helpers';

const PORT = 3013;

describe('GET /exampleSchedule (known handler bug)', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200', async () => {
        const res = await apiGet(server.baseUrl, '/exampleSchedule');
        expect(res.status).toBe(200);
    });

    it('returns Content-Type application/json', async () => {
        const res = await apiGet(server.baseUrl, '/exampleSchedule');
        expect(res.contentType).toBe('application/json');
    });

    it('returns 200 type=ONCE query parameter', async () => {
        const res = await apiGet(server.baseUrl, '/exampleSchedule?type=ONCE');
        const body = parseJson<{ type: 'ONCE' | 'REPEAT' | 'OPEN_CLOSE' }>(res);
        expect(res.status).toBe(200);
        expect(body.type).toBe("ONCE");
    });

    it('returns 200 type=REPEAT&isDays=false', async () => {
        const res = await apiGet(server.baseUrl, '/exampleSchedule?type=REPEAT&isDays=false');
        const body = parseJson<{ type: 'ONCE' | 'REPEAT' | 'OPEN_CLOSE' }>(res);
        expect(res.status).toBe(200);
        expect(body.type).toBe("REPEAT");
    });

    it('returns 200 with type=OPEN_CLOSE&isDays=true', async () => {
        const res = await apiGet(server.baseUrl, '/exampleSchedule?type=OPEN_CLOSE&isDays=true');
        const body = parseJson<{ type: 'ONCE' | 'REPEAT' | 'OPEN_CLOSE' }>(res);
        expect(res.status).toBe(200);
        expect(body.type).toBe("OPEN_CLOSE");
    });

    it('returns 405 for POST /exampleSchedule (correct method rejection)', async () => {
        const res = await apiPost(server.baseUrl, '/exampleSchedule', '', 'application/json');
        expect(res.status).toBe(405);
    });
});
