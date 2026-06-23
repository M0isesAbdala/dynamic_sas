import http from 'http';
import { ContentTypeHeader, type CallBackHandler, type HttpMethod } from "../pathsResolver";
import { createDefaultContentHeader, httpMethodVerification, resolverRequestBody, SYSTEM, type InternalPath } from '../tools';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';

let bash: ChildProcessWithoutNullStreams | null = null;

export function gracefulShutdownBash(): void {
    if (bash !== null) {
        if (SYSTEM === 'LINUX') {
            bash.stdin.write('ctrl+c\nexit\n');
        } else if (SYSTEM === 'WINDOWS') {
            bash.stdin.write('exit\r\n');
        }
        bash.kill('SIGINT');
        bash = null;
    }
}

function buildCommand(command: string) {
    const D = new Date();
    let currentMark: string = `__END__COMMAND_${D.getDate().toString().padStart(1, '0')}_${D.getHours().toString().padStart(1, '0')}:${D.getMinutes().toString().padStart(1, '0')}:${D.getSeconds().toString().padStart(1, '0')}__`;
    const CMD = `${command}\necho ${currentMark}\n`;

    return {
        cmd: CMD,
        mark: currentMark
    }
}

export const executeCli: CallBackHandler = (url: InternalPath, request: http.IncomingMessage, response: http.ServerResponse<http.IncomingMessage>): Promise<void> => {
    return new Promise<void>(async function (resolve, reject) {

        if (request.headers['content-type'] === undefined || request.headers['content-type'] !== 'text/plain') {
            response.writeHead(400);
            response.end('Conteudo errado!', 'utf-8');
            return reject();
        }

        response.writeHead(200, createDefaultContentHeader(ContentTypeHeader.text));

        const BODY: string | null = await resolverRequestBody(request);
        if (BODY !== null) {
            const COMMANDS: string[] = BODY.split('\n');

            let index = -1;
            let isWaiting: boolean = false;
            let buffer: string = '';
            let currentMark: string = '';
            let lastCmd: string = '';
            function nextCommand(param: string): void {
                index++

                if (index >= COMMANDS.length) {
                    if (bash !== null) {
                        bash.stderr.removeListener('data', handleSTDERR);
                        bash.stdout.removeListener('data', handleSTDOUT);
                    }
                    response.end();
                    return resolve();
                }

                let cmd: string | undefined = COMMANDS[index];

                if (bash !== null && cmd !== undefined) {
                    cmd = cmd.replace(/\r/g, '').trim();
                    isWaiting = true;
                    const BUILDE_COMMAND: { cmd: string; mark: string; } = buildCommand(cmd);
                    currentMark = BUILDE_COMMAND.mark;
                    lastCmd = cmd;
                    bash.stdin.write(BUILDE_COMMAND.cmd);
                }
            }

            function handleSTDOUT(data: any): void {
                const OUTPUT: string = data.toString();
                buffer += OUTPUT;
                if (isWaiting && buffer.includes(currentMark)) {
                    const REMOVE_ECO: string = buffer.split('\n').filter(row => !(row.endsWith(lastCmd) || row.includes(currentMark))).join('\n');
                    response.write(REMOVE_ECO);
                    isWaiting = false;
                    buffer = '';
                    nextCommand('handleSTDOUT');
                }
            }

            function handleSTDERR(data: any): void {
                const OUTPUT: string = data.toString();
                buffer += OUTPUT;
                if (isWaiting && buffer.includes(currentMark)) {
                    const REMOVE_ECO: string = buffer.split('\n').filter(row => !(row.endsWith(lastCmd) || row.includes(currentMark))).join('\n');
                    response.write(REMOVE_ECO);
                    isWaiting = false;
                    buffer = '';
                    nextCommand('handleSTDERR');
                }
            }

            if (bash === null) {
                bash = SYSTEM === 'LINUX' ? spawn('sudo', ['-S', 'bash', '-li'], { detached: true })
                    :
                    spawn('cmd.exe', [], {
                        windowsHide: true,
                        detached: true,
                        stdio: ['pipe', 'pipe', 'pipe']
                    });

                function initialize(data: any) {
                    if (bash !== null) {
                        if (SYSTEM === 'LINUX') {
                            bash.stderr.removeListener('data', initialize);
                        } else if (SYSTEM === 'WINDOWS') {
                            bash.stdout.removeListener('data', initialize);
                        }
                        bash.stderr.addListener('data', handleSTDERR);
                        bash.stdout.addListener('data', handleSTDOUT);
                        nextCommand('initialize');
                    }
                }

                if (SYSTEM === 'LINUX') {
                    bash.stderr.addListener('data', initialize);
                } else if (SYSTEM === 'WINDOWS') {
                    bash.stdout.addListener('data', initialize);
                }

                bash.on('close', (code) => {
                    bash = null;
                });
            } else {
                bash.stderr.addListener('data', handleSTDERR);
                bash.stdout.addListener('data', handleSTDOUT);
                nextCommand('else');
            }
        }
    });
}
