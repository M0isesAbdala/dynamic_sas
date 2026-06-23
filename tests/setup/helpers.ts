export type ApiResponse = {
    status: number;
    contentType: string | null;
    text: string;
};

export async function apiGet(base: string, urlPath: string, init?: RequestInit): Promise<ApiResponse> {
    const res = await fetch(`${base}${urlPath}`, { method: 'GET', ...init });
    return { status: res.status, contentType: res.headers.get('content-type'), text: await res.text() };
}

export async function apiPost(
    base: string,
    urlPath: string,
    body: string,
    contentType: string,
): Promise<ApiResponse> {
    const res = await fetch(`${base}${urlPath}`, {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body,
    });
    return { status: res.status, contentType: res.headers.get('content-type'), text: await res.text() };
}

export async function apiDelete(base: string, urlPath: string): Promise<ApiResponse> {
    const res = await fetch(`${base}${urlPath}`, { method: 'DELETE' });
    return { status: res.status, contentType: res.headers.get('content-type'), text: await res.text() };
}

export function parseJson<T>(res: ApiResponse): T {
    return JSON.parse(res.text) as T;
}

// Publishes a script. The path must NOT include the .js suffix — it is added
// automatically by the publishService handler, and this helper normalises it
// so callers can use the same bare name across publish / retrieve / schedule.
export async function publishScript(base: string, scriptPath: string, content: string): Promise<void> {
    const urlPath = scriptPath.endsWith('.js') ? scriptPath : `${scriptPath}.js`;
    const res = await apiPost(base, `/publishService/${urlPath}`, content, 'application/javascript');
    if (res.status !== 200) {
        throw new Error(`Failed to publish ${urlPath}: HTTP ${res.status} — ${res.text}`);
    }
}

export function extractScheduleId(responseText: string): number {
    const match = /id:\s*(\d+)/.exec(responseText);
    if (!match?.[1]) throw new Error(`No schedule id found in: "${responseText}"`);
    return parseInt(match[1], 10);
}
