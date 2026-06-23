import http from 'http';
import path from 'path';
import fs from 'fs';
import { type CallBackHandler, type ResponseClientScheduleEventsUnion } from '../pathsResolver';
import { resolverRequestBody, type InternalPath } from '../tools';
import { createEventSchedule } from './createEventSchedule';

export const schedule: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {
        try {

            if (request.headers['content-type'] === undefined || request.headers['content-type'] !== 'application/json') {
                response.writeHead(400);
                response.end('Conteudo errado!', 'utf-8');
                return reject();
            }

            if (url.directory === url.safePath || `${url.directory}\\` === url.safePath || !fs.existsSync(url.safePath)) {
                response.writeHead(404);
                response.end('Arquivo não encontrado!', 'utf-8');
                return reject();
            }

            const BODY: string | null = await resolverRequestBody(request);
            if (BODY !== undefined) {
                const EVENT: ResponseClientScheduleEventsUnion = JSON.parse(BODY);
                const RESPONSE: string | null = createEventSchedule(EVENT, url.safePath);
                if (RESPONSE !== null) {
                    response.writeHead(200);
                    response.end(RESPONSE, 'utf-8');
                    return resolve();
                }
            }

            response.writeHead(400);
            response.end('Faltou corpo!');
            return resolve();
        } catch (error) {
            response.writeHead(500);
            response.end(JSON.stringify(error), 'utf-8');
            return resolve();
        }
    });
}