import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost, apiDelete, publishScript, parseJson, extractScheduleId } from '../setup/helpers';
import { HELLO_SCRIPT, SAFE_REPEAT_TIME } from '../setup/fixtures';

const PORT = 3011;

const REPEAT_BODY = JSON.stringify({
    type: 'REPEAT',
    parameter: { type: 'NORMAL', timers: [SAFE_REPEAT_TIME] },
});

async function addSchedule(base: string): Promise<number> {
    const res = await apiPost(base, '/schedule/clean-sched-script.js', REPEAT_BODY, 'application/json');
    if (res.status !== 200) throw new Error(`Schedule registration failed: ${res.status} ${res.text}`);
    return extractScheduleId(res.text);
}

async function registeredIds(base: string): Promise<number[]> {
    const res = await apiGet(base, '/listSchedule');
    const body = parseJson<{ ids: Record<string, Array<{ id: number }>> }>(res);
    return Object.values(body.ids).flat().map((e) => e.id);
}

async function deleteAllSchedules(base: string): Promise<void> {
    try {
        const ids = await registeredIds(base);
        for (const id of ids) {
            await apiDelete(base, `/cleanSchedule/${id}`);
        }
    } catch {}
}

describe('DELETE /cleanSchedule/*', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
        await publishScript(server.baseUrl, 'clean-sched-script', HELLO_SCRIPT);
    });

    afterAll(async () => {
        try { await deleteAllSchedules(server.baseUrl); } catch {}
        await server.stop();
    });

    beforeEach(async () => {
        await deleteAllSchedules(server.baseUrl);
    });

    // ── Clear all ──────────────────────────────────────────────────────────────

    it('returns 200 when clearing all schedules (none exist)', async () => {
        const res = await apiDelete(server.baseUrl, '/cleanSchedule');
        expect(res.status).toBe(200);
    });

    it('returns "Agenda limpa!" when clearing all', async () => {
        const res = await apiDelete(server.baseUrl, '/cleanSchedule');
        expect(res.text).toBe('Agenda limpa!');
    });

    it('returns Content-Type text/plain when clearing all', async () => {
        const res = await apiDelete(server.baseUrl, '/cleanSchedule');
        expect(res.contentType).toBe('text/plain');
    });

    it('removes all schedules from the id map after clearing', async () => {
        await addSchedule(server.baseUrl);
        await addSchedule(server.baseUrl);

        await apiDelete(server.baseUrl, '/cleanSchedule');

        const ids = await registeredIds(server.baseUrl);
        expect(ids.length).toBe(0);
    });

    // ── Remove by id ───────────────────────────────────────────────────────────

    it('returns 200 when removing a specific event by id', async () => {
        const id = await addSchedule(server.baseUrl);
        const res = await apiDelete(server.baseUrl, `/cleanSchedule/${id}`);
        expect(res.status).toBe(200);
    });

    it('returns "Evento removido com sucesso!" when removing by id', async () => {
        const id = await addSchedule(server.baseUrl);
        const res = await apiDelete(server.baseUrl, `/cleanSchedule/${id}`);
        expect(res.text).toBe('Evento removido com sucesso!');
    });

    it('removes only the targeted event and leaves others intact', async () => {
        const id1 = await addSchedule(server.baseUrl);
        const id2 = await addSchedule(server.baseUrl);

        await apiDelete(server.baseUrl, `/cleanSchedule/${id1}`);

        const ids = await registeredIds(server.baseUrl);
        expect(ids).not.toContain(id1);
        expect(ids).toContain(id2);
    });

    // ── Error cases ────────────────────────────────────────────────────────────

    it('returns 405 when the sub-path is not a number', async () => {
        const res = await apiDelete(server.baseUrl, '/cleanSchedule/not-a-number');
        expect(res.status).toBe(405);
    });

    it('returns 405 for GET /cleanSchedule', async () => {
        const res = await apiGet(server.baseUrl, '/cleanSchedule');
        expect(res.status).toBe(405);
    });

    it('returns 405 for POST /cleanSchedule', async () => {
        const res = await apiPost(server.baseUrl, '/cleanSchedule', '', 'text/plain');
        expect(res.status).toBe(405);
    });
});
