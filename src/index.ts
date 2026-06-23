import { httpMethodVerification, pathResolver, type Archive, type InternalPath } from './tools.js';
import process from 'node:process';
import http from 'http';
import path from 'path';
import fs from 'fs';
import resolverPaths, { gracefulShutdown } from './pathsResolver';
import { gracefulShutdownBash } from './handlers/executeCli.js';

const SAS_PORT: number = parseInt(process.env['PORT'] ?? '80', 10);
export const WRITE_READ_MEMORY: number = 16 * 1024;
export const DIR: string = path.normalize(process.env['APPS_DIR'] ?? `${process.cwd()}/apps`);

console.clear();

try {
    if (!fs.existsSync(DIR)) {
        fs.mkdirSync(DIR);
    }
} catch (error) {
    process.exit(0)
}

const RESOLVER_PATHS = resolverPaths(DIR);

export type PublishParameter = {
    host: string;
    paths: Archive[];
}

const SAS_SERVER = http.createServer(async (request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>) => {
    const PARSED_URL: URL = new URL(request.url !== undefined ? request.url : '/', `http://${request.headers.host}`);
    const URL_PATH: string = PARSED_URL.pathname;

    for (const KEY of Object.keys(RESOLVER_PATHS)) {
        const HANDLER = RESOLVER_PATHS[KEY];
        if (HANDLER !== undefined) {
            if (HANDLER.type === '/' && URL_PATH === KEY) {
                if (!httpMethodVerification(request, response, HANDLER.method)) {
                    return;
                }
                const PATH: InternalPath = pathResolver(request, PARSED_URL, DIR, KEY);
                return HANDLER.cb(PATH, request, response).catch(() => { });
            } else if (HANDLER.type === '*' && (URL_PATH === KEY || URL_PATH.startsWith(`${KEY}/`))) {
                if (!httpMethodVerification(request, response, HANDLER.method)) {
                    return;
                }
                const PATH: InternalPath = pathResolver(request, PARSED_URL, DIR, KEY);
                return HANDLER.cb(PATH, request, response).catch(() => { });
            }
        }
    }

    response.writeHead(404);
    return response.end();
});

SAS_SERVER.listen(SAS_PORT, () => {
    console.log(`Service sas up ${SAS_PORT}`);
});

function shutdown(param: string) {
    gracefulShutdown();
    gracefulShutdownBash();
    SAS_SERVER.close(() => {
        process.exit(0);
    });
}

process.on('SIGINT', () => shutdown("SIGINT"));