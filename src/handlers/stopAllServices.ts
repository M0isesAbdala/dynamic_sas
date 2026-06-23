import http from 'http';
import path from 'path';
import { ContentTypeHeader, getSas, type CallBackHandler, type HttpMethod } from '../pathsResolver';
import { createDefaultContentHeader, httpMethodVerification, normalizeJs, pathResolver, type InternalPath } from '../tools';
import type { ServicesRegister } from '../sas';

export const stopAllServices: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {

        response.writeHead(
            200,
            createDefaultContentHeader(ContentTypeHeader.text)
        );

        const SAS: ServicesRegister = getSas();

        if (url.directory === url.safePath || `${url.directory}\\` === url.safePath) {
            SAS.stopAllService();
            response.end('Todos os serviços foram finalizados!');
        } else {
            SAS.removeService(normalizeJs(url.safePath));
            response.end('Finalizou o serviço!');
        }

        return resolve();
    });
}