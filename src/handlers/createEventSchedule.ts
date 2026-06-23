import type { CreateSchedule, CreateScheduleEventCallback, CreateScheduleEventCallbackParameter, ScheduleDays, ScheduleEventsUnion } from "../../../schedule/types/Schedule";
import { getSas, getSchedule, getScheduleIds, setScheduleIds, type ResponseClientScheduleEventsUnion, type ScheduleIdentifierWithPath } from "../pathsResolver";
import { spawn, type ChildProcess } from 'child_process';
import { command, saveSchedule } from "../tools";
import { removeEventSchedule } from "./removeEventSchedule";
import { createOnceEvent, createOpenCloseDaysEvent, createOpenCloseEvent, createRepeatDaysEvent, createRepeatHourEvent } from "abdala-schedule";
import type { ServicesRegister } from "../sas";


export function createEventSchedule(event: ResponseClientScheduleEventsUnion, safePath: string): string | null {
    const SAS: ServicesRegister = getSas();
    const SCHEDULE: CreateSchedule = getSchedule();
    
    let ret: string | null = null;
    const scheduleIds: ScheduleIdentifierWithPath = getScheduleIds();

    if (event.type === 'ONCE') {

        const CB: CreateScheduleEventCallback<"ONCE"> = (event: CreateScheduleEventCallbackParameter<"ONCE">) => {
            const COMMAND = command(safePath);
            const CHILD: ChildProcess = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });
            CHILD.on('close', (code) => removeEventSchedule(safePath, event.id));
            SAS.addService(safePath, CHILD);
        }

        const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createOnceEvent(event.parameter, CB));
        if (SCHEDULING_EVENT !== null) {
            ret = 'Agendado serviço execução única!';
            if (scheduleIds[safePath] === undefined) {
                scheduleIds[safePath] = [];
            }
            scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
            ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
        }

    } else if (event.type === 'OPEN_CLOSE') {
        let children: ChildProcess | null = null;

        const CB: CreateScheduleEventCallback<"OPEN_CLOSE"> = (event: CreateScheduleEventCallbackParameter<"OPEN_CLOSE">) => {
            if (event.parameter.isOpen) {
                const COMMAND = command(safePath);
                children = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });
                SAS.addService(safePath, children);
                children.on('close', (code) => { });
            } else {
                if (children !== null) {
                    children.kill('SIGINT');
                    children = null;
                }
            }
        };

        if (event.parameter.type === 'DAYS') {

            for (const KEY of Object.keys(event.parameter.timers)) {
                const DAYS: ScheduleDays = KEY as ScheduleDays;
                if (event.parameter.timers[DAYS] !== undefined) {
                    delete event.parameter.timers[DAYS].timeClose.d;
                    delete event.parameter.timers[DAYS].timeOpen.d;
                }
            }

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createOpenCloseDaysEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado execução de servidor diária!';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        } else if (event.parameter.type === 'NORMAL') {

            delete event.parameter.timers.timeClose.d;
            delete event.parameter.timers.timeOpen.d;

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createOpenCloseEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado execução de servidor com temporização!';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        }
    } else if (event.type === 'REPEAT') {

        let children: ChildProcess | null = null;

        const CB: CreateScheduleEventCallback<"REPEAT"> = (event: CreateScheduleEventCallbackParameter<'REPEAT'>) => {
            if (children !== null) {
                children.kill('SIGINT');
            }
            const COMMAND = command(safePath);
            children = spawn(COMMAND.cmd, COMMAND.parameters, { detached: true });
            SAS.addService(safePath, children);
            children.on('close', (code) => removeEventSchedule(safePath, event.id));
        };

        if (event.parameter.type === 'DAYS') {

            for (const KEY of Object.keys(event.parameter.timers)) {
                const DAYS: ScheduleDays = KEY as ScheduleDays;
                if (event.parameter.timers[DAYS] !== undefined) {
                    for (let index = 0; index < event.parameter.timers[DAYS].length; index++) {
                        if (event.parameter.timers[DAYS][index] !== undefined) {
                            delete event.parameter.timers[DAYS][index]?.d;
                        }
                    }
                }
            }

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createRepeatDaysEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado serviço de execução diária';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        } else if (event.parameter.type === 'NORMAL') {

            for (let index = 0; index < event.parameter.timers.length; index++) {
                if (event.parameter.timers[index] !== undefined) {
                    delete event.parameter.timers[index]?.d;
                }
            }

            const SCHEDULING_EVENT: ScheduleEventsUnion | null = SCHEDULE.addService(createRepeatHourEvent(event.parameter.timers, CB));
            if (SCHEDULING_EVENT !== null) {
                ret = 'Agendado serviço de execução com temporização!';
                if (scheduleIds[safePath] === undefined) {
                    scheduleIds[safePath] = [];
                }
                scheduleIds[safePath].push({ id: SCHEDULING_EVENT.id, event: event });
                ret = ret.concat(` id: ${SCHEDULING_EVENT.id}`);
            }

        }
    }

    if (ret !== null) {
        setScheduleIds(scheduleIds);
        saveSchedule(scheduleIds);
    }

    return ret;
}