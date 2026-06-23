# API Test Suite

Integration tests for all HTTP endpoints exposed by dynamic-sas.

---

## How to Run

```bash
# Run every endpoint test
bun test:api

# Run a single test file
bun test tests/endpoints/publishService.test.ts

# Run with verbose output
bun test tests/endpoints --verbose

# Run with a custom timeout (default: 30 s)
bun test tests/endpoints --timeout 60000
```

Each test file starts its own isolated server subprocess on a dedicated port and tears it down after all tests in that file complete. Tests therefore run in parallel safely.

---

## Prerequisites

| Requirement | Notes |
|---|---|
| `bun` | Used to run the server and the test runner |
| `node` in PATH | Scripts under `apps/` are executed with `node <path>` on Windows |
| Passwordless `sudo` (Linux only) | Scripts are run via `sudo node <path>` on Linux |

The test server uses temporary directories for `apps/` and `schedule.json`, so it never touches the production `apps/` folder or the project-root `schedule.json`.

---

## Folder Structure

```
tests/
  setup/
    server.ts      — starts/stops a test server subprocess on a given port
    helpers.ts     — thin wrappers: apiGet, apiPost, apiDelete, publishScript
    fixtures.ts    — reusable script content and time helpers
  endpoints/
    root.test.ts           port 3001
    publishService.test.ts port 3002
    listServices.test.ts   port 3003
    getService.test.ts     port 3004
    execService.test.ts    port 3005
    execServer.test.ts     port 3006
    exec.test.ts           port 3007
    stopService.test.ts    port 3008
    removeService.test.ts  port 3009
    schedule.test.ts       port 3010
    cleanSchedule.test.ts  port 3011
    listSchedule.test.ts   port 3012
    exampleSchedule.test.ts port 3013
  README.md
```

---

## Adding Tests for a New Endpoint

1. **Pick the next free port** from the table above (e.g., 3014).

2. **Create** `tests/endpoints/myEndpoint.test.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { startTestServer, type TestServer } from '../setup/server';
import { apiGet, apiPost } from '../setup/helpers';

const PORT = 3014;

describe('GET /myEndpoint', () => {
    let server: TestServer;

    beforeAll(async () => {
        server = await startTestServer(PORT);
    });

    afterAll(async () => {
        await server.stop();
    });

    it('returns 200', async () => {
        const res = await apiGet(server.baseUrl, '/myEndpoint');
        expect(res.status).toBe(200);
    });
});
```

3. **Register the route** in `src/pathsResolver.ts` using `INSCRIBER`.

4. **Run** `bun test tests/endpoints/myEndpoint.test.ts` to verify.

---

## Assumptions and Design Decisions

### Integration-only, no mocks
Every test fires real HTTP requests against a real server subprocess. No handlers, modules, or databases are mocked.

### Isolated per file
Each test file gets:
- A fresh server subprocess
- A unique OS temp directory as `APPS_DIR`
- A unique `schedule.json` path inside that temp dir (via `SCHEDULE_FILE` env var)
- A dedicated TCP port

This means test files run safely in parallel. Tests *within* a file run sequentially (Bun's default).

### Script execution tests require `node`
`/execService` and `/execServer` spawn child processes with `node` (Windows) or `sudo node` (Linux). If `node` is not in PATH, those tests will return 404 instead of 200.

### Known bugs are tested as-is
Two bugs in the codebase are tested against their **actual** broken behaviour so that CI will catch any further regressions — and so that fixing the bug causes the relevant tests to fail, making the fix visible in CI:

| Endpoint | Bug | Test file |
|---|---|---|
| `DELETE /removeService/*` | Routed to `stopAllServices` handler; file is never deleted | `removeService.test.ts` |
| `GET /exampleSchedule` | Always returns 405 due to undefined `method` parameter | `exampleSchedule.test.ts` |

### Schedule timing
Schedule tests use `{ hh: 3, mm: 0, ss: 0 }` (3 AM) for recurring events to minimise the chance of an event firing during the test run. ONCE events use a time 5 minutes in the future (computed dynamically in `fixtures.ts`).

### `exec` endpoint uses a persistent shell
`POST /exec` keeps a single `cmd.exe` / `bash -li` alive for the lifetime of the server. Tests use only `echo` to avoid mutating shell state between tests.
