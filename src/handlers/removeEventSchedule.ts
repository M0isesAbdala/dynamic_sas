import { getSas, getSchedule, getScheduleIds, setScheduleIds, type ScheduleIdentifier, type ScheduleIdentifierWithPath } from "../pathsResolver";
import type { ServicesRegister } from "../sas";
import { saveSchedule } from "../tools";

export function removeEventSchedule(safePath: string, id: number) {

    const scheduleIds: ScheduleIdentifierWithPath = getScheduleIds();

    if (scheduleIds[safePath] !== undefined) {
        const INDEX: number = scheduleIds[safePath].findIndex((e: ScheduleIdentifier) => e.id === id);

        if (INDEX > -1) {
            scheduleIds[safePath].splice(INDEX, 1);
        }

        if (scheduleIds[safePath].length === 0) {
            delete scheduleIds[safePath];
        }
    }
    setScheduleIds(scheduleIds);
    saveSchedule(scheduleIds);
    const SAS: ServicesRegister = getSas();
    SAS.removeService(safePath);
}