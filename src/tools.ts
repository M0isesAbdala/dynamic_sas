import path from 'path';
import http from 'http';
import fs from 'fs';
import { WRITE_READ_MEMORY } from '.';
import { ChildProcess, exec, fork, spawn } from 'child_process';
import type { ClientScheduleEvents, ScheduleEventTime } from '../../schedule/types/Schedule';
import { ContentTypeHeader, getArchiveScheduleName, getScheduleIds, type HttpMethod, type ResponseClientScheduleEvents, type ResponseClientScheduleEventsUnion, type SafeResponseClientScheduleEventsUnion, type ScheduleIdentifierWithPath, type TupleClientScheduleEventsWithoutCb } from './pathsResolver';

export type Archive = {
    path: string;
    name: string;
};

export function listArchive(directory: string, subDirectory: string): Archive[] {
    let readArchives: Archive[] = [];
    const ITENS = fs.readdirSync(directory, { withFileTypes: true });

    ITENS.forEach(item => {
        const PATH = path.join(directory, item.name);
        const SUBDIRECTORY = `${subDirectory}/${item.name}`;
        if (item.isDirectory()) {
            readArchives = readArchives.concat(listArchive(PATH, SUBDIRECTORY));
        } else {
            readArchives.push({ path: SUBDIRECTORY, name: item.name });
        }
    });

    return readArchives;
};

export function resolverRequestBody(request: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let body = '';

        request.on('data', chunk => {
            body += chunk.toString();
        });

        request.on('end', () => {
            return resolve(body);
        });

        request.on('error', () => {
            return reject(null);
        });
    })
}

export function createScheduleExample(): TupleClientScheduleEventsWithoutCb {
    const NOW = new Date();

    const TIME: ScheduleEventTime = {
        d: NOW.getDate(),
        hh: NOW.getHours(),
        mm: NOW.getMinutes(),
        ss: NOW.getSeconds()
    }

    const TIME_WITHOUT_D: ScheduleEventTime = {
        hh: NOW.getHours(),
        mm: NOW.getMinutes(),
        ss: NOW.getSeconds()
    }

    const RESPONSE: TupleClientScheduleEventsWithoutCb = [
        {
            type: 'ONCE',
            parameter: TIME
        },
        {
            type: 'REPEAT',
            parameter: {
                type: 'DAYS',
                timers: {
                    SUN: [TIME_WITHOUT_D],
                    MON: [TIME_WITHOUT_D],
                    TUE: [TIME_WITHOUT_D],
                    WED: [TIME_WITHOUT_D],
                    THU: [TIME_WITHOUT_D],
                    FRI: [TIME_WITHOUT_D],
                    SAT: [TIME_WITHOUT_D]
                }
            }
        },
        {
            type: 'REPEAT',
            parameter: {
                type: 'NORMAL',
                timers: [TIME_WITHOUT_D]
            }
        },
        {
            type: 'OPEN_CLOSE',
            parameter: {
                type: 'DAYS',
                timers: {
                    SUN: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    },
                    MON: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    },
                    TUE: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    },
                    WED: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    },
                    THU: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    },
                    FRI: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    },
                    SAT: {
                        timeOpen: TIME_WITHOUT_D,
                        timeClose: TIME_WITHOUT_D
                    }
                }
            }
        },
        {
            type: 'OPEN_CLOSE',
            parameter: {
                type: 'NORMAL',
                timers: {
                    timeOpen: TIME_WITHOUT_D,
                    timeClose: TIME_WITHOUT_D
                }
            }
        }
    ];
    return RESPONSE;
}

function detectingSystem(): 'WINDOWS' | 'LINUX' {
    const plataforma = process.platform;
    if (plataforma === 'win32') {
        return 'WINDOWS';
    } else {
        return 'LINUX';
    }
}

export const SYSTEM = detectingSystem();

export function command(path: string): { cmd: string, parameters: string[] } {
    return SYSTEM === 'LINUX' ? { cmd: 'sudo', parameters: ['node', path] } : { cmd: 'node', parameters: [path] };
}

function writeScheduleJson(param: ScheduleIdentifierWithPath): void {
    const EVENTS: SafeResponseClientScheduleEventsUnion[] = [];
    for (const KEY of Object.keys(param)) {
        if (param[KEY] !== undefined) {
            for (let index = 0; index < param[KEY].length; index++) {
                const EVENT: { id: number; event: ResponseClientScheduleEventsUnion; } | undefined = param[KEY][index];
                if (EVENT !== undefined) {
                    EVENTS.push({ path: KEY, event: EVENT.event });
                }
            }
        }
    }

    const WRITE_STREAM: fs.WriteStream = fs.createWriteStream(getArchiveScheduleName(), { highWaterMark: WRITE_READ_MEMORY });
    WRITE_STREAM.write(JSON.stringify(EVENTS));
    WRITE_STREAM.close();
}

let eventToSaveSchedule: NodeJS.Timeout | null = null;

export function saveSchedule(param: ScheduleIdentifierWithPath) {

    if (eventToSaveSchedule !== null) {
        clearTimeout(eventToSaveSchedule);
    }
    eventToSaveSchedule = setTimeout(() => {
        writeScheduleJson(param);
        if (eventToSaveSchedule) {
            clearTimeout(eventToSaveSchedule);
        }
        eventToSaveSchedule = null;
    }, 5000);
}

export function createDefaultContentHeader(type: ContentTypeHeader): http.OutgoingHttpHeaders {
    return {
        'Content-Type': type
    }
}

export function httpMethodVerification(request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>, method: HttpMethod): boolean {
    if (request.method !== method) {
        response.writeHead(405);
        response.end('Método errado!', 'utf-8');
        return false;
    }
    return true;
}

export type InternalPath = { url: URL; path: string, subPath: string, safePath: string, directory: string };

export function pathResolver(request: http.IncomingMessage, url: URL, directory: string, subPath: string): InternalPath {
    const SUB_PATH: string = url.pathname.slice(subPath.length);
    const PATH: string = path.join(directory, SUB_PATH);
    const SAFE_PATH: string = path.normalize(PATH);

    return {
        url: url,
        path: PATH,
        subPath: SUB_PATH,
        safePath: SAFE_PATH,
        directory: directory
    }
}

export function normalizeJs(path: string): string {
    return path.endsWith('.js') ? path : path.concat('.js');
}