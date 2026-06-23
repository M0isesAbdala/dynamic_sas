import http from 'http';
import { ContentTypeHeader, type CallBackHandler, type HttpMethod } from '../pathsResolver';
import { createDefaultContentHeader, httpMethodVerification, listArchive, type Archive, type InternalPath } from '../tools';

export const listAllServices: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {

        const ARCHIS: Archive[] = listArchive(url.directory, '');
        response.writeHead(
            200,
            createDefaultContentHeader(ContentTypeHeader.json)
        );
        response.end(JSON.stringify(ARCHIS));
        return resolve();
    });
}