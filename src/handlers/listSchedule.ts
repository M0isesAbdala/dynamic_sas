import http from 'http';
import { ContentTypeHeader, getSchedule, getScheduleIds, type CallBackHandler } from '../pathsResolver';
import { createDefaultContentHeader, type InternalPath } from '../tools';

export const listSchedule: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise((resolve, reject) => {

        response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.json));

        response.end(JSON.stringify({
            ids: getScheduleIds(),
            events: getSchedule().listEvents()
        }));

        return resolve();
    });
}