# dynamic-sas

**dynamic-sas** (Service as a Script) is a lightweight HTTP management server that lets you deploy, execute, schedule, and stop Node.js scripts over HTTP. You upload `.js` scripts to the server and then trigger them on demand or on a schedule — without restarting the server.

Originally designed for Raspberry Pi, it runs on both Linux and Windows with a single binary built from TypeScript via Bun.

---

## Quick Start

```bash
# Install dependencies
bun install

# Start the server (port 80, apps/ relative to cwd)
bun run start
```

The server listens on **port 80** by default. All managed scripts live under `<cwd>/apps/` by default. Both can be overridden with environment variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `80` | HTTP port to listen on |
| `APPS_DIR` | `<cwd>/apps` | Directory where scripts are stored |
| `SCHEDULE_FILE` | `<cwd>/schedule.json` | Path to the schedule persistence file |

**Verify it's running:**

```bash
curl http://localhost/
```

Response — a JSON array of all registered endpoints:

```json
[
  { "path": "/", "description": "root" },
  { "path": "/execService", "description": "..." },
  ...
]
```

---

## Dependencies

### `abdala-schedule`

Source: [github.com/M0isesAbdala/abdala-schedule](https://github.com/M0isesAbdala/abdala-schedule)

A lightweight TypeScript scheduler for Node.js and Bun with zero runtime dependencies. It executes callbacks at precise wall-clock times and supports three event models: one-shot, recurring, and open/close windows (e.g. business hours). Installed via the `package.json` GitHub reference:

```json
"abdala-schedule": "M0isesAbdala/abdala-schedule"
```

#### Scheduler instance

`createSchedule()` returns the scheduler used in `src/pathsResolver.ts`:

| Method | Description |
|---|---|
| `addService(event)` | Registers an event, assigns a unique id, returns the registered event or `null` |
| `removeService(id)` | Cancels a registered event by id; fires the close callback for open/close events |
| `gracefulShutdown()` | Cancels all timers; fires close callbacks for any active open/close events |
| `listEvents()` | Returns pending fire times and ids (debug use) |

#### Event factory functions

All factories return an event object or `null` if validation fails (e.g. time already passed, empty config). Pass the result directly to `addService`.

| Factory | Fires when | Returns `null` if |
|---|---|---|
| `createOnceEvent(time, cb)` | Once at the specified wall-clock time; does not reschedule | Scheduled time has already passed |
| `createRepeatHourEvent(times[], cb)` | Each time in the array, daily, cycling indefinitely | Array is empty |
| `createRepeatDaysEvent(daysConfig, cb)` | Specific times on specific weekdays (searches up to 8 days ahead) | Config object is empty |
| `createOpenCloseEvent(config, cb)` | Alternates open/close callbacks daily | Never |
| `createOpenCloseDaysEvent(daysConfig, cb)` | Open/close with different hours per weekday; unconfigured days treated as closed | Config object is empty |

#### Callback signature

The callback receives an event parameter object. For open/close events, `event.parameter.isOpen` distinguishes the two states:

```typescript
// ONCE / REPEAT
const cb = (event: { id: number }) => { /* runs the script */ };

// OPEN_CLOSE
const cb = (event: { id: number; parameter: { isOpen: boolean } }) => {
    if (event.parameter.isOpen) { /* start process */ }
    else                        { /* stop process  */ }
};
```

#### Time format

All time fields use `{ d?, hh, mm, ss }` where `d` is the day of the month (current month/year only). Repeat and open/close events omit `d`.

```typescript
// Used by ONCE
{ d: 19, hh: 14, mm: 30, ss: 0 }

// Used by REPEAT / OPEN_CLOSE
{ hh: 8, mm: 0, ss: 0 }
```

---

## How Routes Work

Routes are registered in `src/pathsResolver.ts` using the `inscribe` function. Each route has:

| Field | Type | Description |
|---|---|---|
| `type` | `'/'` or `'*'` | Exact match (`/`) or prefix match (`*`) |
| `method` | `HttpMethod` | One of `GET POST PUT DELETE PATCH HEAD OPTIONS` |
| `description` | `string` | Human-readable description returned by `GET /` |
| `cb` | `CallBackHandler` | The handler function |

**Route matching logic (from `src/index.ts`):**

```typescript
// type '/' → URL must equal the key exactly
if (HANDLER.type === '/' && URL_PATH === KEY) { ... }

// type '*' → URL must equal the key OR start with key + '/'
if (HANDLER.type === '*' && (URL_PATH === KEY || URL_PATH.startsWith(`${KEY}/`))) { ... }
```

If no route matches, the server responds `404`. If the HTTP method does not match the registered method, the server responds `405 Method Not Allowed`.

Before dispatching to the handler, the server resolves the URL into an `InternalPath` struct and passes it as the first argument:

```typescript
const PATH: InternalPath = pathResolver(request, PARSED_URL, DIR, KEY);
return HANDLER.cb(PATH, request, response);
```

---

## Adding a New Endpoint

A handler is a plain function matching the `CallBackHandler` type:

```typescript
type CallBackHandler = (
    url: InternalPath,
    request: http.IncomingMessage,
    response: http.ServerResponse
) => Promise<void>;
```

`InternalPath` bundles the resolved paths for the request:

```typescript
type InternalPath = {
    url:       URL;     // parsed URL (use url.searchParams for query params)
    path:      string;  // absolute path into apps/ (no normalization)
    subPath:   string;  // everything after the route prefix
    safePath:  string;  // path.normalize(path) — use this for fs calls
    directory: string;  // the apps/ root directory
};
```

**1. Create the handler file** (`src/handlers/myEndpoint.ts`):

```typescript
import http from 'http';
import { type CallBackHandler } from '../pathsResolver';
import { type InternalPath } from '../tools';

export const myEndpoint: CallBackHandler = (url: InternalPath, request, response) => {
    return new Promise<void>((resolve, reject) => {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ ok: true }));
        return resolve();
    });
};
```

**2. Register it in `src/pathsResolver.ts`:**

```typescript
import { myEndpoint } from './handlers/myEndpoint.js';

// Inside resolverPaths():
inscribe('/myEndpoint', '/', 'My custom endpoint', 'GET', myEndpoint);
```

---

## HTTP Methods

The `HttpMethod` type supports:

```typescript
type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';
```

Method enforcement is automatic. If a client sends `POST` to a `GET`-only route, the server responds:

```
HTTP 405
Método errado!
```

---

## Route Parameters

There are no named route parameters (no `:id` syntax). Instead, **prefix-matched routes** (`type: '*'`) receive everything after the route prefix as `url.subPath`, which is already resolved to a filesystem path in `url.safePath`.

The server calls `pathResolver` before dispatching every request:

```typescript
export function pathResolver(request, url, directory, routeKey): InternalPath {
    const subPath  = url.pathname.slice(routeKey.length); // e.g. "/myFolder/server"
    const filePath = path.join(directory, subPath);       // e.g. "<cwd>/apps/myFolder/server"
    const safePath = path.normalize(filePath);            // normalized, absolute
    return { url, path: filePath, subPath, safePath, directory };
}
```

**Example:**

```
GET /execService/myApp/worker
                ^^^^^^^^^^^^^^
                subPath → url.subPath = "/myApp/worker"
                file    → url.safePath = "<cwd>/apps/myApp/worker"
```

The `.js` extension is appended by handlers that need it via `normalizeJs(url.safePath)`.

---

## Query Parameters

Query parameters are read from `url.url.searchParams`:

```typescript
const value = url.url.searchParams.get('paramName');
```

Built-in endpoints that accept query parameters:

| Endpoint | Parameter | Default | Description |
|---|---|---|---|
| `/execService/*` | `timeout` | `1000` ms | Kills the child process after this many milliseconds |
| `/execServer/*` | `timeout` | `1000` ms | Closes the HTTP response after this many milliseconds (process keeps running) |
| `/exampleSchedule` | `type` | — | `ONCE`, `REPEAT`, or `OPEN_CLOSE` |
| `/exampleSchedule` | `isDays` | — | `true` or `false` (filters day-based vs. time-based examples) |

---

## Request Bodies

### Reading the body

The utility `resolverRequestBody` in `src/tools.ts` reads the full request body as a string:

```typescript
export function resolverRequestBody(request: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let body = '';
        request.on('data', chunk => { body += chunk.toString(); });
        request.on('end',  () => resolve(body));
        request.on('error', () => reject(null));
    });
}
```

### Content-Type enforcement

Handlers validate `Content-Type` manually. Sending the wrong type returns `400`.

| Endpoint | Required Content-Type |
|---|---|
| `POST /publishService/*` | `application/javascript` |
| `POST /exec` | `text/plain` |
| `POST /schedule/*` | `application/json` |

---

## Responses

All responses are written via Node's `http.ServerResponse`. Three content types are used:

```typescript
enum ContentTypeHeader {
    text       = 'text/plain',
    json       = 'application/json',
    javascript = 'application/javascript'
}
```

Helper to set the header:

```typescript
function createDefaultContentHeader(type: ContentTypeHeader): http.OutgoingHttpHeaders {
    return { 'Content-Type': type };
}
```

### Status codes used by built-in endpoints

| Code | Meaning |
|---|---|
| `200` | Success |
| `400` | Wrong Content-Type or malformed body |
| `404` | Script file not found |
| `405` | Wrong HTTP method |
| `500` | Unexpected server error |

### JSON response example

```typescript
response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.json));
response.end(JSON.stringify({ key: 'value' }));
```

### Streaming response

Handlers can pipe child process output directly to the response:

```typescript
CHILD.stdout?.pipe(response);
CHILD.stderr?.pipe(response);
```

---

## Middleware / Interceptors

There is no middleware chain. The only cross-cutting behavior is `httpMethodVerification`, called automatically by the server loop in `src/index.ts` before every handler dispatch — handlers do not need to call it themselves:

```typescript
export function httpMethodVerification(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    method: HttpMethod
): boolean {
    if (request.method !== method) {
        response.writeHead(405);
        response.end('Método errado!', 'utf-8');
        return false;
    }
    return true;
}
```

---

## Built-in Endpoints

### `GET /`

Lists every registered route.

**Response:** `application/json`

```json
[
  { "path": "/", "description": "root" },
  { "path": "/execService", "description": "Caminho para execução de script com timeout. ..." }
]
```

---

### `GET /execService/<script-path>`

Runs a script and pipes its stdout/stderr to the HTTP response. The process is killed after `timeout` ms.

The running process is tracked in `ServicesRegister` and removed on close.

**Query parameters:**

| Name | Default | Description |
|---|---|---|
| `timeout` | `1000` | Milliseconds before the child process is killed |

**Example:**

```bash
curl "http://localhost/execService/myApp/worker?timeout=5000"
```

**Response:** `text/plain` — stdout/stderr output of the script while it runs.

**Errors:**

- `404` — script file does not exist under `apps/`

---

### `GET /execServer/<script-path>`

Runs a script as a **long-running background process**. Streams stdout/stderr to the HTTP response for `timeout` ms, then closes the response — but the process keeps running.

Use this for scripts that start a server or daemon.

**Query parameters:**

| Name | Default | Description |
|---|---|---|
| `timeout` | `1000` | Milliseconds to keep the HTTP response open |

**Example:**

```bash
curl "http://localhost/execServer/myApp/httpServer?timeout=2000"
```

**Response:** `text/plain` — initial output of the script for the first `timeout` ms.

**Errors:**

- `404` — script file does not exist under `apps/`

> **Difference from `/execService`:** `/execService` kills the process at timeout. `/execServer` only closes the HTTP connection at timeout; the process continues running.

---

### `POST /exec`

Executes one or more shell commands using a persistent `bash -li` (Linux) or `cmd.exe` (Windows) process. Commands are sequenced: each command must complete before the next starts, detected via a sentinel `echo` marker.

**Request:**

- Content-Type: `text/plain`
- Body: newline-separated shell commands

```
ls -la
echo hello
pwd
```

**Response:** `text/plain` — the stdout/stderr output of each command, streamed.

**Example:**

```bash
curl -X POST http://localhost/exec \
  -H "Content-Type: text/plain" \
  --data $'ls /tmp\necho done'
```

**Errors:**

- `400` — missing or wrong Content-Type

> **Note:** On Windows (`cmd.exe`), multi-command sequencing via newlines can be unreliable when reusing the persistent shell process across requests. Use `&&` to chain multiple operations in a single request body line if ordering matters.

---

### `POST /publishService/<script-path>`

Saves the request body as a `.js` file under `apps/`. Sub-directories are created automatically. If the file already exists, it is overwritten. The `.js` extension is appended if the URL does not include it.

**Request:**

- Content-Type: `application/javascript`
- Body: raw JavaScript source

**Example:**

```bash
curl -X POST http://localhost/publishService/myApp/worker \
  -H "Content-Type: application/javascript" \
  --data-binary @worker.js
```

**Response:** `text/plain` — `Sucesso!`

**Errors:**

- `400` — missing or wrong Content-Type, or filesystem error

---

### `GET /listServices`

Returns a recursive listing of all files under `apps/`.

**Response:** `application/json`

```json
[
  { "path": "/myApp/worker.js", "name": "worker.js" },
  { "path": "/myApp/server.js", "name": "server.js" }
]
```

---

### `GET /service/<script-path>`

Returns the raw JavaScript source of a script. The `.js` extension is appended automatically if omitted.

**Response:** `application/javascript` — the `.js` file contents.

**Example:**

```bash
curl http://localhost/service/myApp/worker.js
```

**Errors:**

- `404` — script file does not exist

---

### `GET /stopService/<script-path>`

Stops a running service by sending `SIGINT` to its child process.

- **No sub-path** (`GET /stopService`) — stops **all** running services.
- **With sub-path** (`GET /stopService/myApp/worker`) — stops only that service. Include the `.js` extension to match the key used in the process registry.

**Response:** `text/plain`

- All services stopped: `Todos os serviços foram finalizados!`
- One service stopped: `Finalizou o serviço!`

**Example:**

```bash
# Stop all
curl http://localhost/stopService

# Stop one (include .js to match registry key)
curl http://localhost/stopService/myApp/worker.js
```

---

### `DELETE /removeService/<script-path>`

Intended to permanently delete a script file and stop its process.

> **Known bug:** This route is currently wired to the `stopAllServices` handler instead of the `removeService` handler. As a result, `DELETE /removeService/<path>` behaves identically to `GET /stopService/<path>` — it stops the process but does **not** delete the file from disk and does **not** clean up scheduled events. The correct `removeService.ts` handler exists in the codebase but is not imported or registered in `pathsResolver.ts`.

---

### `POST /schedule/<script-path>`

Registers a scheduled execution event for a script. The script must already exist under `apps/`. Schedules persist to `schedule.json` (or the path set by `SCHEDULE_FILE`) and are restored on server restart.

**Request:**

- Content-Type: `application/json`
- Body: a schedule event object (see formats below)

**Response:** `text/plain` — confirmation message with the assigned event id, e.g.:

```
Agendado serviço execução única! id: 3
```

**Errors:**

- `400` — wrong Content-Type or missing body
- `404` — script file does not exist
- `500` — invalid JSON body

#### Schedule event formats

**`ONCE` — run once at a specific date and time:**

```json
{
  "type": "ONCE",
  "parameter": {
    "d": 19,
    "hh": 14,
    "mm": 30,
    "ss": 0
  }
}
```

`d` = day of month (1–31), `hh` = hour (0–23), `mm` = minute (0–59), `ss` = second (0–59).

---

**`REPEAT` / `NORMAL` — repeat at the same time(s) every day:**

```json
{
  "type": "REPEAT",
  "parameter": {
    "type": "NORMAL",
    "timers": [
      { "hh": 8, "mm": 0, "ss": 0 },
      { "hh": 20, "mm": 0, "ss": 0 }
    ]
  }
}
```

---

**`REPEAT` / `DAYS` — repeat at different times per day of week:**

```json
{
  "type": "REPEAT",
  "parameter": {
    "type": "DAYS",
    "timers": {
      "MON": [{ "hh": 9, "mm": 0, "ss": 0 }],
      "WED": [{ "hh": 9, "mm": 0, "ss": 0 }],
      "FRI": [{ "hh": 9, "mm": 0, "ss": 0 }]
    }
  }
}
```

Day keys: `SUN MON TUE WED THU FRI SAT`.

---

**`OPEN_CLOSE` / `NORMAL` — start at open time, stop at close time (daily):**

```json
{
  "type": "OPEN_CLOSE",
  "parameter": {
    "type": "NORMAL",
    "timers": {
      "timeOpen":  { "hh": 8,  "mm": 0, "ss": 0 },
      "timeClose": { "hh": 18, "mm": 0, "ss": 0 }
    }
  }
}
```

---

**`OPEN_CLOSE` / `DAYS` — different open/close times per day of week:**

```json
{
  "type": "OPEN_CLOSE",
  "parameter": {
    "type": "DAYS",
    "timers": {
      "MON": {
        "timeOpen":  { "hh": 9,  "mm": 0, "ss": 0 },
        "timeClose": { "hh": 17, "mm": 0, "ss": 0 }
      },
      "SAT": {
        "timeOpen":  { "hh": 10, "mm": 0, "ss": 0 },
        "timeClose": { "hh": 14, "mm": 0, "ss": 0 }
      }
    }
  }
}
```

---

### `GET /exampleSchedule`

Returns example schedule payloads pre-populated with the current time.

**Query parameters:**

| Name | Values | Description |
|---|---|---|
| `type` | `ONCE`, `REPEAT`, `OPEN_CLOSE` | Filter by event type |
| `isDays` | `true`, `false` | Filter by `DAYS` vs `NORMAL` variant |

**Example:**

```bash
curl "http://localhost/exampleSchedule?type=ONCE"
curl "http://localhost/exampleSchedule?type=REPEAT&isDays=true"
curl "http://localhost/exampleSchedule?type=OPEN_CLOSE&isDays=false"
```

> **Known bug:** The `exampleSchedule` handler always responds `405 Method Not Allowed`. The inner `httpMethodVerification` call receives `undefined` for the `method` argument, so every request fails the method check. Use the example JSON from this README directly to construct schedule payloads.

---

### `DELETE /cleanSchedule/<id>`

Removes a scheduled event.

- **No sub-path** (`DELETE /cleanSchedule`) — cancels **all** scheduled events and clears `schedule.json`.
- **With numeric id** (`DELETE /cleanSchedule/3`) — removes only that event by id.

**Response:** `text/plain`

- All cleared: `Agenda limpa!`
- One removed: `Evento removido com sucesso!`
- Invalid id: `405 Parâmetro errado!`

**Example:**

```bash
# Remove event with id 3
curl -X DELETE http://localhost/cleanSchedule/3

# Clear everything
curl -X DELETE http://localhost/cleanSchedule
```

---

### `GET /listSchedule`

Returns the current schedule state.

**Response:** `application/json`

```json
{
  "id": {
    "C:\\path\\to\\apps\\myApp\\server.js": [
      {
        "id": 1,
        "event": {
          "type": "OPEN_CLOSE",
          "parameter": {
            "type": "NORMAL",
            "timers": {
              "timeOpen":  { "hh": 10, "mm": 0, "ss": 0 },
              "timeClose": { "hh": 18, "mm": 0, "ss": 0 }
            }
          }
        }
      }
    ]
  },
  "events": [ ... ]
}
```

- `id` — map of script path → array of `{ id, event }` registered for that script
- `events` — active event list from the scheduler engine

---

## Complete Workflow Example

```bash
# 1. Publish a script
curl -X POST http://localhost/publishService/demo/hello \
  -H "Content-Type: application/javascript" \
  --data-binary $'console.log("hello from dynamic-sas")'

# 2. Verify it was saved
curl http://localhost/listServices

# 3. Run it once (kills after 2 seconds)
curl "http://localhost/execService/demo/hello?timeout=2000"

# 4. Schedule it to run every day at 09:00
curl -X POST http://localhost/schedule/demo/hello.js \
  -H "Content-Type: application/json" \
  -d '{
    "type": "REPEAT",
    "parameter": {
      "type": "NORMAL",
      "timers": [{ "hh": 9, "mm": 0, "ss": 0 }]
    }
  }'

# 5. Check the schedule
curl http://localhost/listSchedule

# 6. Remove the scheduled event (use id from step 4 response)
curl -X DELETE http://localhost/cleanSchedule/1

# 7. Stop any running instances
curl http://localhost/stopService/demo/hello.js
```

---

## Scripts & Build

```bash
# Development (runs TypeScript source directly via Bun)
bun run start

# Bundle to ESM (dist/index.js)
bun run build

# Compile a standalone Windows binary (ravenServer.exe)
bun run compile

# Run the API integration test suite
bun run test:api
```

Type-check without emitting:

```bash
bunx tsc --noEmit
```
