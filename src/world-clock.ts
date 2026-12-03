import type { JsonValue } from "@rollrook-ai/sdk";

/** A city the world clock keeps the time of. */
export interface WorldClockCity {
    name: string;
    /** The time zone's identifier, such as `Asia/Shanghai`, or a fixed offset such as `GMT+0800`. */
    time_zone_id: string;
}

/** A moment as a time zone's wall clock and calendar show it. */
export interface ZonedTime {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    /** 0 for Sunday through 6 for Saturday. */
    weekday: number;
}

/** The world clock's cities and the time in their zones. */
export class WorldClock {
    /** The setting the cities are kept in. */
    static readonly SETTING_KEY = "cities";

    /** The weekdays as the display spells them, Sunday first. */
    static readonly LIST_WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    /** What the tooltip calls a zone that is a fixed offset from UTC. */
    static readonly FIXED_OFFSET_DETAIL = "Fixed offset";

    /** How identifiers of zones that are fixed offsets from UTC start. */
    static readonly LIST_FIXED_OFFSET_PREFIXES = ["UTC", "GMT"];

    /** A fixed offset's identifier, as `GMT+0800`, `UTC+08:00` or `GMT-5`. */
    static readonly FIXED_OFFSET_PATTERN = /^(?:UTC|GMT)(?:([+-])(\d{1,2}):?(\d{2})?)?$/;

    private static readonly MINUTE_MS = 60_000;
    private static readonly DAY_MS = 86_400_000;
    private static readonly map_formatters = new Map<string, Intl.DateTimeFormat>();

    /**
     * Read the cities setting, keeping the entries that name a known zone.
     *
     * @param value - the setting's value
     * @returns the cities, in order
     */
    static parse_cities(value: JsonValue | undefined): WorldClockCity[] {
        if (!Array.isArray(value)) {
            return [];
        }
        const list_cities: WorldClockCity[] = [];
        for (const item of value) {
            if (
                typeof item === "object"
                && item !== null
                && !Array.isArray(item)
                && typeof item["name"] === "string"
                && typeof item["timeZoneId"] === "string"
            ) {
                list_cities.push({ name: item["name"], time_zone_id: item["timeZoneId"] });
            }
        }
        return list_cities;
    }

    /**
     * @param list_cities - the cities, in order
     * @returns them as the setting keeps them
     */
    static to_setting(list_cities: WorldClockCity[]): JsonValue {
        return list_cities.map((city: WorldClockCity) => ({ name: city.name, timeZoneId: city.time_zone_id }));
    }

    /**
     * @param a - a city
     * @param b - another city
     * @returns whether they are the same entry on the clock
     */
    static is_same(a: WorldClockCity, b: WorldClockCity): boolean {
        return a.name === b.name && a.time_zone_id === b.time_zone_id;
    }

    /**
     * The city a zone is named after, as "Los Angeles" for `America/Los_Angeles`.
     *
     * @param time_zone_id - the zone's identifier
     * @returns the city
     */
    static city_for_zone(time_zone_id: string): WorldClockCity {
        const last = time_zone_id.split("/").at(-1) ?? time_zone_id;
        return {
            name: last.replaceAll("_", " "),
            time_zone_id,
        };
    }

    /**
     * The offset from UTC of a fixed-offset zone.
     *
     * @param time_zone_id - the zone's identifier
     * @returns the offset in minutes, or undefined for a zone with rules
     */
    static fixed_offset_minutes(time_zone_id: string): number | undefined {
        const match = WorldClock.FIXED_OFFSET_PATTERN.exec(time_zone_id);
        if (match === null) {
            return undefined;
        }
        const [, sign, hours, minutes] = match;
        if (sign === undefined || hours === undefined) {
            return 0;
        }
        const total = Number(hours) * 60 + Number(minutes ?? "0");
        return sign === "-" ? -total : total;
    }

    /**
     * A fixed offset's identifier as the clock stores it.
     *
     * @param offset_minutes - the offset from UTC
     * @returns the identifier, as `GMT+0800`
     */
    static fixed_offset_id(offset_minutes: number): string {
        const sign = offset_minutes < 0 ? "-" : "+";
        const absolute = Math.abs(offset_minutes);
        const hours = String(Math.floor(absolute / 60)).padStart(2, "0");
        const minutes = String(absolute % 60).padStart(2, "0");
        return `GMT${sign}${hours}${minutes}`;
    }

    /**
     * Whether the clock can show a zone.
     *
     * @param time_zone_id - the zone's identifier
     * @returns true for a fixed offset or a zone this browser knows
     */
    static is_known_zone(time_zone_id: string): boolean {
        return WorldClock.zoned(time_zone_id, new Date()) !== undefined;
    }

    /**
     * A moment on a zone's clock and calendar.
     *
     * @param time_zone_id - the zone's identifier
     * @param date - the moment
     * @returns the zone's time, or undefined for a zone this browser does not know
     */
    static zoned(time_zone_id: string, date: Date): ZonedTime | undefined {
        const offset_minutes = WorldClock.fixed_offset_minutes(time_zone_id);
        if (offset_minutes !== undefined) {
            const shifted = new Date(date.getTime() + offset_minutes * WorldClock.MINUTE_MS);
            return {
                year: shifted.getUTCFullYear(),
                month: shifted.getUTCMonth() + 1,
                day: shifted.getUTCDate(),
                hour: shifted.getUTCHours(),
                minute: shifted.getUTCMinutes(),
                weekday: shifted.getUTCDay(),
            };
        }
        const formatter = WorldClock.formatter(time_zone_id);
        if (formatter === undefined) {
            return undefined;
        }
        const map_parts = new Map<string, string>();
        for (const part of formatter.formatToParts(date)) {
            map_parts.set(part.type, part.value);
        }
        return {
            year: Number(map_parts.get("year")),
            month: Number(map_parts.get("month")),
            day: Number(map_parts.get("day")),
            hour: Number(map_parts.get("hour")) % 24,
            minute: Number(map_parts.get("minute")),
            weekday: WorldClock.LIST_WEEKDAY_NAMES.indexOf(map_parts.get("weekday") ?? ""),
        };
    }

    /**
     * @param time - a zone's time
     * @returns the 24-hour clock, as "09:05"
     */
    static clock_text(time: ZonedTime): string {
        return `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`;
    }

    /**
     * @param time - a zone's time
     * @returns the weekday, as "Tue"
     */
    static weekday_text(time: ZonedTime): string {
        return WorldClock.LIST_WEEKDAY_NAMES[time.weekday] ?? "";
    }

    /**
     * @param time - a zone's time
     * @returns the date, as "2026-10-20"
     */
    static date_text(time: ZonedTime): string {
        return `${String(time.year).padStart(4, "0")}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
    }

    /**
     * How many days a zone's date is ahead of the date here, behind when negative.
     *
     * @param time - the zone's time
     * @param date - the moment it shows
     * @returns the difference in days
     */
    static day_offset(time: ZonedTime, date: Date): number {
        const here = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
        const there = Date.UTC(time.year, time.month - 1, time.day);
        return Math.round((there - here) / WorldClock.DAY_MS);
    }

    /**
     * @param day_offset - the difference in days, nonzero
     * @returns "+1d" or "−1d"
     */
    static day_offset_text(day_offset: number): string {
        return day_offset > 0 ? `+${day_offset}d` : `−${Math.abs(day_offset)}d`;
    }

    /**
     * The zone's abbreviation, or for a fixed offset from UTC that it is one.
     *
     * @param time_zone_id - the zone's identifier
     * @param date - the moment, since abbreviations change with daylight saving
     * @returns "PST", "GMT+8" or "Fixed offset"
     */
    static zone_name(time_zone_id: string, date: Date): string {
        if (WorldClock.LIST_FIXED_OFFSET_PREFIXES.some((prefix: string) => time_zone_id.startsWith(prefix))) {
            return WorldClock.FIXED_OFFSET_DETAIL;
        }
        try {
            const parts = new Intl.DateTimeFormat("en-US", {
                timeZone: time_zone_id,
                timeZoneName: "short",
            }).formatToParts(date);
            return parts.find((part: Intl.DateTimeFormatPart) => part.type === "timeZoneName")?.value ?? time_zone_id;
        } catch (err: unknown) {
            if (err instanceof RangeError) {
                return time_zone_id;
            }
            throw err;
        }
    }

    private static formatter(time_zone_id: string): Intl.DateTimeFormat | undefined {
        const cached = WorldClock.map_formatters.get(time_zone_id);
        if (cached !== undefined) {
            return cached;
        }
        try {
            const formatter = new Intl.DateTimeFormat("en-US", {
                timeZone: time_zone_id,
                year: "numeric",
                month: "numeric",
                day: "numeric",
                hour: "numeric",
                minute: "numeric",
                weekday: "short",
                hourCycle: "h23",
            });
            WorldClock.map_formatters.set(time_zone_id, formatter);
            return formatter;
        } catch (err: unknown) {
            if (err instanceof RangeError) {
                return undefined;
            }
            throw err;
        }
    }
}
