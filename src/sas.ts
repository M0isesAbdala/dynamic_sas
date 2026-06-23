import { ChildProcess } from 'child_process';

export type ServicesRegister = {
    addService: (name: string, children: ChildProcess) => void;
    removeService: (name: string) => void;
    stopAllService: () => void;
    stopService: (name: string) => void;
}

export function createServiceRegister(): ServicesRegister {
    let services: Record<string, ChildProcess> = {};

    function addService(name: string, children: ChildProcess): void {
        if (services[name] !== undefined) {
            services[name].kill('SIGINT');
        }

        services[name] = children;
    };

    function removeService(name: string): void {
        if (services[name] !== undefined) {
            services[name].kill('SIGINT');
            delete services[name];
        }
    };

    function stopAllService(): void {
        for (const KEY of Object.keys(services)) {
            if (services[KEY] !== undefined) {
                services[KEY].kill('SIGINT');
            }
        }
        services = {};
    }

    function stopService(name: string): void {
        if (services[name] !== undefined) {
            services[name].kill('SIGINT');
        }
    }

    return {
        addService,
        removeService,
        stopAllService,
        stopService
    }
}