import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete, publishScript, parseJson } from '../setup/helpers';
import { HELLO_SCRIPT } from '../setup/fixtures';

const PORT = 3012;

describe('GET /listSchedule', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        try { await apiDelete(server.baseUrl, '/cleanSchedule'); } catch {}
        await server.stop();
    });

    it('returns 200', async () => {
        const res = await apiGet(server.baseUrl, '/listSchedule');
        expect(res.status).toBe(200);
    });

    it('returns Content-Type application/json', async () => {
        const res = await apiGet(server.baseUrl, '/listSchedule');
        expect(res.contentType).toBe('application/json');
    });

    it('returns an object with id and events fields', async () => {
        const res = await apiGet(server.baseUrl, '/listSchedule');
        const body = parseJson<{ ids: unknown; events: unknown }>(res);
        expect(body).toHaveProperty('ids');
        expect(body).toHaveProperty('events');
    });

    it('id field is a plain object (not null, not array)', async () => {
        const res = await apiGet(server.baseUrl, '/listSchedule');
        const body = parseJson<{ ids: unknown }>(res);
        expect(typeof body.ids).toBe('object');
        expect(body.ids).not.toBeNull();
        expect(Array.isArray(body.ids)).toBe(false);
    });

    it('events field is an array', async () => {
        const res = await apiGet(server.baseUrl, '/listSchedule');
        const body = parseJson<{ events: unknown[] }>(res);
        expect(Array.isArray(body.events)).toBe(true);
    });

    it('id is empty when no schedules have been registered', async () => {
        const res = await apiGet(server.baseUrl, '/listSchedule');
        const body = parseJson<{ ids: Record<string, unknown> }>(res);
        expect(Object.keys(body.ids).length).toBe(0);
    });

    it('reflects a registered schedule in the id map', async () => {
        await publishScript(server.baseUrl, 'ls-sched-script', HELLO_SCRIPT);

        const schedBody = JSON.stringify({
            type: 'REPEAT',
            parameter: { type: 'NORMAL', timers: [{ hh: 3, mm: 0, ss: 0 }] },
        });
        await apiPost(server.baseUrl, '/schedule/ls-sched-script.js', schedBody, 'application/json');

        const res = await apiGet(server.baseUrl, '/listSchedule');
        const body = parseJson<{ ids: Record<string, unknown[]>; events: unknown[] }>(res);

        expect(Object.keys(body.ids).length).toBeGreaterThan(0);
        expect(body.events.length).toBeGreaterThan(0);
    });

    it('returns 405 for POST /listSchedule', async () => {
        const res = await apiPost(server.baseUrl, '/listSchedule', '', 'text/plain');
        expect(res.status).toBe(405);
    });

    it('returns 405 for DELETE /listSchedule', async () => {
        const res = await apiDelete(server.baseUrl, '/listSchedule');
        expect(res.status).toBe(405);
    });
});
