import http from 'http';
import { ContentTypeHeader, type CallBackHandler, type HttpMethod, type TupleClientScheduleEventsWithoutCb } from '../pathsResolver';
import { createDefaultContentHeader, createScheduleExample, httpMethodVerification, type InternalPath } from '../tools';

export const exampleSchedule: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise((resolve, reject) => {

        response.writeHead(
            200,
            createDefaultContentHeader(ContentTypeHeader.json)
        );

        const RESPONSE: TupleClientScheduleEventsWithoutCb = createScheduleExample();

        const TYPE: string | undefined = url.url.searchParams.get('type') as string | undefined;
        if (TYPE === 'ONCE') {
            return response.end(JSON.stringify(RESPONSE[0]));
        } else if (TYPE === 'OPEN_CLOSE') {
            const DAYS: string | undefined = url.url.searchParams.get('isDays') as string | undefined;
            if (DAYS === 'true') {
                return response.end(JSON.stringify(RESPONSE[3]));
            } else if (DAYS === 'false') {
                return response.end(JSON.stringify(RESPONSE[4]));
            }
            return response.end(JSON.stringify(RESPONSE.slice(3, 4)));
        } else if (TYPE === 'REPEAT') {
            const DAYS: string | undefined = url.url.searchParams.get('isDays') as string | undefined;
            if (DAYS === 'true') {
                return response.end(JSON.stringify(RESPONSE[1]));
            } else if (DAYS === 'false') {
                return response.end(JSON.stringify(RESPONSE[2]));
            }
            return response.end(JSON.stringify(RESPONSE.slice(1, 2)));
        }

        return response.end(JSON.stringify(RESPONSE));
    });
}