import http from 'http';
import fs from 'fs';
import { getDefaultTimeOut, getSas, type CallBackHandler } from "../pathsResolver";
import { command, normalizeJs, type InternalPath } from '../tools';
import { spawn, type ChildProcess } from 'child_process';
import type { ServicesRegister } from '../sas';

export const executeServer: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {

        if (!fs.existsSync(normalizeJs(url.safePath))) {
            response.writeHead(404);
            response.end('Arquivo não encontrado!', 'utf-8');
            return reject();
        }

        let timeout: string | null = url.url.searchParams.get('timeout');
        let parsed_timeout: number = getDefaultTimeOut();
        if (timeout !== null) {
            let num: number = parseInt(timeout, 10);
            if (!isNaN(num)) {
                parsed_timeout = num;
            }
        }

        const SAS: ServicesRegister = getSas();
        const COMMAND = command(url.safePath);
        const CHILD: ChildProcess = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });

        SAS.addService(url.safePath, CHILD);

        if (CHILD.stderr !== null) {
            CHILD.stderr.pipe(response);
        }

        if (CHILD.stdout) {
            CHILD.stdout.pipe(response);
        }

        const X: NodeJS.Timeout = setTimeout(() => {
            clearTimeout(X);
            response.end();
        }, parsed_timeout);

        CHILD.on('close', (code) => {
            SAS.removeService(url.safePath);
        });

        return resolve();
    });
}