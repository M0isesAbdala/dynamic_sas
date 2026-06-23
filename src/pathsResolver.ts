import http from 'http';
import path from 'path';
import { command, saveSchedule, type InternalPath } from "./tools.js";
import fs from 'fs';
import { spawn, type ChildProcess } from 'child_process';
import { createServiceRegister, type ServicesRegister } from './sas.js';
import { createOnceEvent, createOpenCloseDaysEvent, createOpenCloseEvent, createRepeatDaysEvent, createRepeatHourEvent, createSchedule } from 'abdala-schedule';
import type { CreateSchedule, CreateScheduleEventCallback, CreateScheduleEventCallbackParameter, ScheduleDays, ScheduleEventOpenCloseParametersDays, ScheduleEventOpenCloseTimerParameter, ScheduleEventParameterType, ScheduleEventRepeatParameterDays, ScheduleEventRepeatUnion, ScheduleEvents, ScheduleEventsUnion, ScheduleEventTime, ScheduleEventType } from '../../schedule/types/Schedule.js';
import { cleanSchedule } from './handlers/cleanSchedule.js';
import { root } from './handlers/root.js';
import { executeServer } from './handlers/executeServer.js';
import { executeCli } from './handlers/executeCli.js';
import { listAllServices } from './handlers/listAllServices.js';
import { getFileService } from './handlers/getFileService.js';
import { stopAllServices } from './handlers/stopAllServices.js';
import { publishService } from './handlers/publishService.js';
import { schedule } from './handlers/schedule.js';
import { exampleSchedule } from './handlers/exampleSchedule.js';
import { executeService } from './handlers/executeService.js';
import { listSchedule } from './handlers/listSchedule.js';

export type TypeUrl = '/' | '*';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';

export type CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>) => Promise<void>;

export type HandlePaths = {
    method: HttpMethod;
    type: TypeUrl;
    description: string;
    cb: CallBackHandler;
}

function createPath(type: TypeUrl, description: string, method: HttpMethod, cb: CallBackHandler): HandlePaths {
    return {
        type,
        description,
        method,
        cb
    }
}

export type ResponseClientScheduleEventsRepeat<T extends ScheduleEventParameterType> = {
    type: T;
    timers: T extends 'DAYS' ? ScheduleEventRepeatParameterDays : ScheduleEventTime[];
};

export type ResponseClientScheduleEventsOpenClose<T extends ScheduleEventParameterType> = {
    type: T;
    timers: T extends 'DAYS' ? ScheduleEventOpenCloseParametersDays : ScheduleEventOpenCloseTimerParameter;
};

export type ResponseClientScheduleEventsRepeatUnion = ResponseClientScheduleEventsRepeat<'DAYS'> | ResponseClientScheduleEventsRepeat<'NORMAL'>;
export type ResponseClientScheduleEventsOpenCloseUnion = ResponseClientScheduleEventsOpenClose<'DAYS'> | ResponseClientScheduleEventsOpenClose<'NORMAL'>;

export type ResponseClientScheduleEvents<T extends ScheduleEventType> = T extends 'ONCE' ?
    {
        type: T;
        parameter: ScheduleEventTime
    }
    : T extends 'REPEAT' ?
    {
        type: T;
        parameter: ResponseClientScheduleEventsRepeatUnion
    } :
    {
        type: T;
        parameter: ResponseClientScheduleEventsOpenCloseUnion
    };

export type ResponseClientScheduleEventsUnion = ResponseClientScheduleEvents<'ONCE'> | ResponseClientScheduleEvents<'REPEAT'> | ResponseClientScheduleEvents<'OPEN_CLOSE'>;

export type TupleClientScheduleEventsWithoutCb = [
    ResponseClientScheduleEvents<'ONCE'>,
    ResponseClientScheduleEvents<'REPEAT'>,
    ResponseClientScheduleEvents<'REPEAT'>,
    ResponseClientScheduleEvents<'OPEN_CLOSE'>,
    ResponseClientScheduleEvents<'OPEN_CLOSE'>
];

export type SafeResponseClientScheduleEventsUnion = {
    path: string;
    event: ResponseClientScheduleEventsUnion;
};

export type ScheduleIdentifier = { id: number, event: ResponseClientScheduleEventsUnion };

export type ScheduleIdentifierWithPath = Record<string, ScheduleIdentifier[]>;

const SAS: ServicesRegister = createServiceRegister();
const SCHEDULE: CreateSchedule = createSchedule();

const ARCHIVE_SCHEDULE_NAME: string = path.normalize(
    process.env['SCHEDULE_FILE'] ?? path.join(process.cwd(), 'schedule.json')
);

export enum ContentTypeHeader {
    text = 'text/plain',
    json = 'application/json',
    javascript = 'application/javascript'
};

const RESOLVER_PATHS: Record<string, HandlePaths> = {};
let scheduleIds: ScheduleIdentifierWithPath = {};
const DEFAULT_TIME_OUT: number = 1000;

export function getSchedule(): CreateSchedule {
    return SCHEDULE;
}

export function getSas(): ServicesRegister {
    return SAS;
}

export function getDefaultTimeOut(): number {
    return DEFAULT_TIME_OUT;
}

export function getPaths(): Record<string, HandlePaths> {
    return RESOLVER_PATHS;
}

export function getArchiveScheduleName(): string {
    return ARCHIVE_SCHEDULE_NAME;
}

export function setScheduleIds(param: ScheduleIdentifierWithPath) {
    scheduleIds = param;
}

export function getScheduleIds(): ScheduleIdentifierWithPath {
    return scheduleIds;
}

function removeEventSchedule(safePath: string, id: number) {

    if (scheduleIds[safePath] !== undefined) {
        const INDEX: number = scheduleIds[safePath].findIndex((e: ScheduleIdentifier) => e.id === id);

        if (INDEX > -1) {
            scheduleIds[safePath].splice(INDEX, 1);
        }

        if (scheduleIds[safePath].length === 0) {
            delete scheduleIds[safePath];
        }
    }

    saveSchedule(scheduleIds);
    SAS.removeService(safePath);
}

export function createEventSchedule(event: ResponseClientScheduleEventsUnion, safePath: string): string | null {
    let ret: string | null = null;
    if (event.type === 'ONCE') {

        const CB: CreateScheduleEventCallback<"ONCE"> = (event: CreateScheduleEventCallbackParameter<"ONCE">) => {
            const COMMAND = command(safePath);
            const CHILD: ChildProcess = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });
            CHILD.on('close', (code) => removeEventSchedule(safePath, event.id));
            SAS.addService(safePath, CHILD);
        }

        const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createOnceEvent(event.parameter, CB));
        if (SCHEDULING_EVENT !== null) {
            ret = 'Agendado serviço execução única!';
            if (scheduleIds[safePath] === undefined) {
                scheduleIds[safePath] = [];
            }
            scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
            ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
        }

    } else if (event.type === 'OPEN_CLOSE') {
        let children: ChildProcess | null = null;

        const CB: CreateScheduleEventCallback<"OPEN_CLOSE"> = (event: CreateScheduleEventCallbackParameter<"OPEN_CLOSE">) => {
            if (event.parameter.isOpen) {
                const COMMAND = command(safePath);
                children = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });
                SAS.addService(safePath, children);
                children.on('close', (code) => { });
            } else {
                if (children !== null) {
                    children.kill('SIGINT');
                    children = null;
                }
            }
        };

        if (event.parameter.type === 'DAYS') {

            for (const KEY of Object.keys(event.parameter.timers)) {
                const DAYS: ScheduleDays = KEY as ScheduleDays;
                if (event.parameter.timers[DAYS] !== undefined) {
                    delete event.parameter.timers[DAYS].timeClose.d;
                    delete event.parameter.timers[DAYS].timeOpen.d;
                }
            }

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createOpenCloseDaysEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado execução de servidor diária!';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        } else if (event.parameter.type === 'NORMAL') {

            delete event.parameter.timers.timeClose.d;
            delete event.parameter.timers.timeOpen.d;

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createOpenCloseEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado execução de servidor com temporização!';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        }
    } else if (event.type === 'REPEAT') {

        let children: ChildProcess | null = null;

        const CB: CreateScheduleEventCallback<"REPEAT"> = (event: CreateScheduleEventCallbackParameter<'REPEAT'>) => {
            if (children !== null) {
                children.kill('SIGINT');
            }
            const COMMAND = command(safePath);
            children = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });
            SAS.addService(safePath, children);
            children.on('close', (code) => removeEventSchedule(safePath, event.id));
        };

        if (event.parameter.type === 'DAYS') {

            for (const KEY of Object.keys(event.parameter.timers)) {
                const DAYS: ScheduleDays = KEY as ScheduleDays;
                if (event.parameter.timers[DAYS] !== undefined) {
                    for (let index = 0; index < event.parameter.timers[DAYS].length; index++) {
                        if (event.parameter.timers[DAYS][index] !== undefined) {
                            delete event.parameter.timers[DAYS][index]?.d;
                        }
                    }
                }
            }

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createRepeatDaysEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado serviço de execução diária';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        } else if (event.parameter.type === 'NORMAL') {

            for (let index = 0; index < event.parameter.timers.length; index++) {
                if (event.parameter.timers[index] !== undefined) {
                    delete event.parameter.timers[index]?.d;
                }
            }

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createRepeatHourEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado serviço de execução com temporização!';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        }
    }

    if (ret !== null) {
        saveSchedule(scheduleIds);
    }

    return ret;
}

function inscribe(urlPath: string, type: TypeUrl, description: string, method: HttpMethod, cb: CallBackHandler): void {
    RESOLVER_PATHS[urlPath] = createPath(type, description, method, cb);
}

export default function resolverPaths(directory: string) {
    inscribe('/', '/', 'root', 'GET', root);
    inscribe('/execService', '*', 'Caminho para execução de script com timeout. (Perfeito para scripts simples). url-parameters timeout=1000 (valor padrão 1s)', 'GET', executeService);
    inscribe('/execServer', '*', 'Caminho para execução de script sem timeout. (Perfeito para servidores).', 'GET', executeServer);
    inscribe('/exec', '/', 'Executa comandos shell/cli.', 'POST', executeCli);
    inscribe('/listServices', '/', 'Lista todos os scripts.', 'GET', listAllServices);
    inscribe('/service', '*', 'Retorna o scripts.', 'GET', getFileService);
    inscribe('/stopService', '*', 'Para todos os serviços ou o que foi passado no path.', 'GET', stopAllServices);
    inscribe('/removeService', '*', 'Remove permanentemente um serviço.', 'DELETE', stopAllServices);
    inscribe('/publishService', '*', 'Aceita script js para ser executados sob demanda.', 'POST', publishService);
    inscribe('/schedule', '*', 'Agenda execução de scripts.', 'POST', schedule);
    inscribe('/exampleSchedule', '/', 'Mostra exemplos de agendamento. url-parameters type=ONCE/REPEAT/OPEN_CLOSE | isDays=true/false', 'GET', exampleSchedule);
    inscribe('/cleanSchedule', '*', 'Limpa a agenda por id ou toda.', 'DELETE', cleanSchedule);
    inscribe('/listSchedule', '/', 'Mostra agenda e eventos.', 'GET', listSchedule);

    try {
        const FILE = fs.readFileSync(ARCHIVE_SCHEDULE_NAME, 'utf8');
        const EVENTS: SafeResponseClientScheduleEventsUnion[] = JSON.parse(FILE);

        for (let index = 0; index < EVENTS.length; index++) {
            const EVENT: SafeResponseClientScheduleEventsUnion | undefined = EVENTS[index];
            if (EVENT !== undefined) {
                createEventSchedule(EVENT.event, EVENT.path);
            }
        }

    } catch (error) {

    }

    return RESOLVER_PATHS;
};

export function gracefulShutdown(): void {
    SAS.stopAllService();
    SCHEDULE.gracefulShutdown();
}