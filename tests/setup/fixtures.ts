/** Prints to stdout and exits immediately. */
export const HELLO_SCRIPT = `console.log('hello-from-sas');`;

/** Prints to stdout, then keeps the process alive. */
export const LONG_RUNNING_SCRIPT = [
    `console.log('long-running-started');`,
    `setInterval(function() {}, 1000);`,
].join('\n');

/** Prints two lines and exits. */
export const MULTI_LINE_SCRIPT = [
    `console.log('line-one');`,
    `console.log('line-two');`,
].join('\n');

export function customServer(port: number): string {
    const SERVER: string = `
    import http from 'http';

    const SERVER = http.createServer((request, response) => {
        response.writeHead(200);
        response.end('test', 'utf-8');
    });

    SERVER.listen(${port}, () => {
        console.log('server on');
    })`;

    return SERVER;
};

/** Writes to stderr and exits. */
export const STDERR_SCRIPT = `process.stderr.write('stderr-output\\n');`;

/** Returns a ScheduleEventTime with hh/mm/ss set 5 minutes from now. */
export function futureSafeTime(): { d: number; hh: number; mm: number; ss: number } {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 5);
    return { d: d.getDate(), hh: d.getHours(), mm: d.getMinutes(), ss: 0 };
}

/** A safe time unlikely to match the clock during tests (03:00:00). */
export const SAFE_REPEAT_TIME = { hh: 3, mm: 0, ss: 0 };
