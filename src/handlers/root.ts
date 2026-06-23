import http from 'http';
import { ContentTypeHeader, getPaths, type CallBackHandler, type HandlePaths, type HttpMethod } from "../pathsResolver";
import { createDefaultContentHeader, httpMethodVerification, type InternalPath } from '../tools';

export const root: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {

        const REPONSE: { path: string, description: string }[] = [];
        const RESOLVER_PATHS: Record<string, HandlePaths> = getPaths();

        for (const KEY of Object.keys(RESOLVER_PATHS)) {

            if (KEY === url.url.hostname) {
                continue;
            }

            const HANDLER: HandlePaths | undefined = RESOLVER_PATHS[KEY];
            if (HANDLER !== undefined) {
                REPONSE.push({
                    path: KEY,
                    description: HANDLER.description
                });
            }

        }

        response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.json));

        response.end(JSON.stringify(REPONSE));

        return resolve();
    });
}
