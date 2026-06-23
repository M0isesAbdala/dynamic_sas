import http from 'http';
import fs from 'fs';
import { ContentTypeHeader, getSchedule, getScheduleIds, setScheduleIds, type CallBackHandler, type HttpMethod, type ResponseClientScheduleEventsUnion, type ScheduleIdentifierWithPath } from "../pathsResolver";
import { createDefaultContentHeader, saveSchedule, type InternalPath } from '../tools';
import type { CreateSchedule } from '../../../schedule/types/Schedule';

export const cleanSchedule: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise((resolve, reject) => {

        const SCHEDULE: CreateSchedule = getSchedule();
        if (url.subPath === '' || url.subPath === '/') {
            response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.text));
            SCHEDULE.gracefulShutdown();
            setScheduleIds({});
            saveSchedule({});
            response.end('Agenda limpa!', 'utf-8');
        } else {
            const ID: number = parseInt(url.subPath.replaceAll('/', ''), 10);
            if (!isNaN(ID)) {
                SCHEDULE.removeService(ID);
                const SCHEDULE_IDS: ScheduleIdentifierWithPath = getScheduleIds();
                for (const KEY of Object.keys(SCHEDULE_IDS)) {
                    if (SCHEDULE_IDS[KEY] !== undefined) {
                        const INDEX: number = SCHEDULE_IDS[KEY].findIndex((e: { id: number; event: ResponseClientScheduleEventsUnion; }) => e.id === ID);
                        if (INDEX !== -1) {
                            SCHEDULE_IDS[KEY].splice(INDEX, 1);
                        }
                        if (SCHEDULE_IDS[KEY].length === 0) {
                            delete SCHEDULE_IDS[KEY];
                        }
                    }
                }
                setScheduleIds(SCHEDULE_IDS);
                saveSchedule(SCHEDULE_IDS);
                response.writeHead(200);
                response.end('Evento removido com sucesso!', 'utf-8');
            } else {
                response.writeHead(405);
                response.end('Parâmetro errado!', 'utf-8');
            }
        }

        return resolve();
    });
}