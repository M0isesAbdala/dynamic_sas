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
import { createEventSchedule } from './handlers/createEventSchedule.js';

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