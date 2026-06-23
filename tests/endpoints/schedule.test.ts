import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete, publishScript } from '../setup/helpers';
import { HELLO_SCRIPT, futureSafeTime, SAFE_REPEAT_TIME } from '../setup/fixtures';

const PORT = 3010;

describe('POST /schedule/*', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'sched-script', HELLO_SCRIPT);
    });

    afterAll(async () => {
        await apiDelete(server.baseUrl, '/cleanSchedule');
        await server.stop();
    });

    // ── Success cases ──────────────────────────────────────────────────────────

    it('returns 200 for a ONCE event on an existing script', async () => {
        const body = JSON.stringify({ type: 'ONCE', parameter: futureSafeTime() });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/json');
        expect(res.status).toBe(200);
    });

    it('response body contains the assigned event id for ONCE', async () => {
        const body = JSON.stringify({ type: 'ONCE', parameter: futureSafeTime() });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/json');
        expect(res.text).toMatch(/id:\s*\d+/);
    });

    it('returns 200 for a REPEAT / NORMAL event', async () => {
        const body = JSON.stringify({
            type: 'REPEAT',
            parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] },
        });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/json');
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/id:\s*\d+/);
    });

    it('returns 200 for a REPEAT / DAYS event', async () => {
        const body = JSON.stringify({
            type: 'REPEAT',
            parameter: {
                type: 'DAYS',
                timers: {
                    MON: [SAFE_REPEAT_TIME],
                    WED: [SAFE_REPEAT_TIME],
                    FRI: [SAFE_REPEAT_TIME],
                },
            },
        });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/json');
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/id:\s*\d+/);
    });

    it('returns 200 for an OPEN_CLOSE / NORMAL event', async () => {
        const body = JSON.stringify({
            type: 'OPEN_CLOSE',
            parameter: {
                type: 'NORMAL',
                timers: {
                    timeOpen: { hh: 3, mm: 0, ss: 0 },
                    timeClose: { hh: 4, mm: 0, ss: 0 },
                },
            },
        });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/json');
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/id:\s*\d+/);
    });

    it('returns 200 for an OPEN_CLOSE / DAYS event', async () => {
        const body = JSON.stringify({
            type: 'OPEN_CLOSE',
            parameter: {
                type: 'DAYS',
                timers: {
                    MON: { timeOpen: { hh: 3, mm: 0, ss: 0 }, timeClose: { hh: 4, mm: 0, ss: 0 } },
                    FRI: { timeOpen: { hh: 3, mm: 0, ss: 0 }, timeClose: { hh: 4, mm: 0, ss: 0 } },
                },
            },
        });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/json');
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/id:\s*\d+/);
    });

    // ── Error cases ────────────────────────────────────────────────────────────

    it('returns 400 when Content-Type is text/plain', async () => {
        const body = JSON.stringify({ type: 'REPEAT', parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] } });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'text/plain');
        expect(res.status).toBe(400);
    });

    it('returns 400 when Content-Type is application/javascript', async () => {
        const body = JSON.stringify({ type: 'REPEAT', parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] } });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', body, 'application/javascript');
        expect(res.status).toBe(400);
    });

    it('returns 400 when Content-Type header is missing', async () => {
        const res = await fetch(`${server.baseUrl}/schedule/sched-script.js`, {
            method: 'POST',
            body: JSON.stringify({ type: 'REPEAT', parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] } }),
        });
        expect(res.status).toBe(400);
        await res.text();
    });

    it('returns 404 when the target script does not exist', async () => {
        const body = JSON.stringify({ type: 'REPEAT', parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] } });
        const res = await apiPost(server.baseUrl, '/schedule/nonexistent.js', body, 'application/json');
        expect(res.status).toBe(404);
    });

    it('returns 404 when the URL omits .js and the file is not found', async () => {
        const body = JSON.stringify({ type: 'REPEAT', parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] } });
        const res = await apiPost(server.baseUrl, '/schedule/sched-script', body, 'application/json');
        expect(res.status).toBe(404);
    });

    it('returns 404 when called without a sub-path', async () => {
        const body = JSON.stringify({ type: 'REPEAT', parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] } });
        const res = await apiPost(server.baseUrl, '/schedule', body, 'application/json');
        expect(res.status).toBe(404);
    });

    it('returns 500 when the request body is not valid JSON', async () => {
        const res = await apiPost(server.baseUrl, '/schedule/sched-script.js', 'not-json', 'application/json');
        expect(res.status).toBe(500);
    });

    it('returns 405 for GET /schedule/sched-script.js', async () => {
        const res = await apiGet(server.baseUrl, '/schedule/sched-script.js');
        expect(res.status).toBe(405);
    });
});
