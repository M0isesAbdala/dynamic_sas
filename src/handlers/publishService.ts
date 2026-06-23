
import http from 'http';
import path from 'path';
import fs from 'fs';
import { ContentTypeHeader, type CallBackHandler } from '../pathsResolver';
import { createDefaultContentHeader, normalizeJs, type InternalPath } from '../tools';
import { WRITE_READ_MEMORY } from '..';

export const publishService: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async (resolve, reject) => {
        try {

            if (request.headers['content-type'] === undefined || request.headers['content-type'] !== 'application/javascript') {
                response.writeHead(400);
                response.end('Conteudo errado!', 'utf-8');
                return reject();
            }

            const FOLDER: string = path.dirname(url.safePath);
            const SAFE_PATH: string = normalizeJs(url.safePath);

            if (fs.existsSync(SAFE_PATH) && !fs.statSync(SAFE_PATH).isDirectory()) {
                fs.unlinkSync(SAFE_PATH);
            }

            if (!fs.existsSync(FOLDER)) {
                fs.mkdirSync(FOLDER, { recursive: true });
            }

            const WRITE_STREAM = fs.createWriteStream(SAFE_PATH, { highWaterMark: WRITE_READ_MEMORY });

            request.pipe(WRITE_STREAM);

            request.on('close', () => {
                response.writeHead(
                    200,
                    createDefaultContentHeader(ContentTypeHeader.text)
                );
                response.end('Sucesso!');
                return resolve();
            });

        } catch (err) {
            response.writeHead(400);
            return response.end(JSON.stringify(err), 'utf-8');
        }
    });
}