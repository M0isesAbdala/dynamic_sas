import http from 'http';
import fs from 'fs';
import { ContentTypeHeader, type CallBackHandler, type HttpMethod } from "../pathsResolver";
import { WRITE_READ_MEMORY } from '..';
import { createDefaultContentHeader, normalizeJs, pathResolver, type InternalPath } from '../tools';

export const getFileService: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {

        const SAFE_PATH = normalizeJs(url.safePath);

        if (!fs.existsSync(SAFE_PATH)) {
            response.writeHead(404);
            response.end('Arquivo não encontrado!', 'utf-8');
            return reject();
        }

        response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.javascript));

        const READ_STREAM = fs.createReadStream(SAFE_PATH, { highWaterMark: WRITE_READ_MEMORY });
        READ_STREAM.pipe(response);
        return resolve();
    });
}