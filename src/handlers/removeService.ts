import http from 'http';
import path from 'path';
import fs from 'fs';
import { ContentTypeHeader, getSas, getSchedule, getScheduleIds, type CallBackHandler, type ResponseClientScheduleEventsUnion, type ScheduleIdentifier, type ScheduleIdentifierWithPath } from "../pathsResolver";
import { createDefaultContentHeader, normalizeJs, saveSchedule, type InternalPath } from '../tools';
import type { ServicesRegister } from '../sas';
import type { CreateSchedule } from '../../../schedule/types/Schedule';

export function removeService(directory: string, urlPath: string): CallBackHandler {
    return function callback(url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>) {
        return new Promise<void>(async function (resolve, reject) {
            const SAFE_PATH: string = normalizeJs(url.safePath);
            if (!fs.existsSync(SAFE_PATH)) {
                response.writeHead(404);
                response.end('Arquivo não encontrado!', 'utf-8');
                return reject();
            }

            fs.rmSync(url.safePath);

            const SAS: ServicesRegister = getSas();
            SAS.removeService(url.safePath);

            const SCHEDULE: CreateSchedule = getSchedule();
            const SCHEDULE_IDS: ScheduleIdentifierWithPath = getScheduleIds();

            if (SCHEDULE_IDS[SAFE_PATH] !== undefined) {
                for (let index = 0; index < SCHEDULE_IDS[SAFE_PATH].length; index++) {
                    const EVENT: ScheduleIdentifier | undefined = SCHEDULE_IDS[SAFE_PATH][index];
                    if (EVENT !== undefined) {
                        SCHEDULE.removeService(EVENT.id);
                    }
                }
                delete SCHEDULE_IDS[SAFE_PATH];
                saveSchedule(SCHEDULE_IDS);
            }

            response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.text));
            response.end('Serviço removido com sucesso!', 'utf-8');
            return resolve();
        });
    }
}