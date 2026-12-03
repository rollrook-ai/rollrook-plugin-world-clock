import { WorldClock } from "./world-clock.js";
import type { WorldClockCity } from "./world-clock.js";

/** One zone the search knows by its name and abbreviation. */
export interface NamedZone {
    time_zone_id: string;
    /** The zone's generic name, as "Pacific Time". */
    name: string;
    /** The zone's abbreviation now, as "PST"; empty when it has only an offset. */
    abbreviation: string;
}

/**
 * Finding cities and zones by what people type, offline: cities time zones
 * are named after, fixed offsets from UTC ("UTC+8", "GMT-5:30", "+8"),
 * abbreviations ("PST") and zone names ("Pacific"), as RollRook's own
 * settings do.
 */
export class TimeZoneSearch {
    /** The most cities a search returns. */
    static readonly CITY_RESULT_LIMIT = 6;

    /** The most zones a search returns. */
    static readonly ZONE_RESULT_LIMIT = 6;

    /** The widest offset any zone has, in hours. */
    static readonly MAXIMUM_OFFSET_HOURS = 14;

    /** The name of UTC itself. */
    static readonly UTC_NAME = "UTC";

    /** A fixed offset as typed: "UTC", "GMT", "Z", "UTC+8", "GMT-05", "UTC+5:30" or a bare "+8". */
    static readonly OFFSET_PATTERN = /^(?:(?:UTC|GMT)\s*)?([+-])(\d{1,2})(?::?(\d{2}))?$/i;

    /** Cities people often keep the time of, with their zones. */
    static readonly LIST_COMMON_CITIES: readonly WorldClockCity[] = [
        { name: "Shanghai", time_zone_id: "Asia/Shanghai" },
        { name: "Hong Kong", time_zone_id: "Asia/Hong_Kong" },
        { name: "Taipei", time_zone_id: "Asia/Taipei" },
        { name: "Tokyo", time_zone_id: "Asia/Tokyo" },
        { name: "Seoul", time_zone_id: "Asia/Seoul" },
        { name: "Singapore", time_zone_id: "Asia/Singapore" },
        { name: "Bangkok", time_zone_id: "Asia/Bangkok" },
        { name: "Mumbai", time_zone_id: "Asia/Kolkata" },
        { name: "Dubai", time_zone_id: "Asia/Dubai" },
        { name: "Moscow", time_zone_id: "Europe/Moscow" },
        { name: "Istanbul", time_zone_id: "Europe/Istanbul" },
        { name: "Berlin", time_zone_id: "Europe/Berlin" },
        { name: "Paris", time_zone_id: "Europe/Paris" },
        { name: "London", time_zone_id: "Europe/London" },
        { name: "São Paulo", time_zone_id: "America/Sao_Paulo" },
        { name: "New York", time_zone_id: "America/New_York" },
        { name: "Chicago", time_zone_id: "America/Chicago" },
        { name: "Denver", time_zone_id: "America/Denver" },
        { name: "San Francisco", time_zone_id: "America/Los_Angeles" },
        { name: "Seattle", time_zone_id: "America/Los_Angeles" },
        { name: "Vancouver", time_zone_id: "America/Vancouver" },
        { name: "Honolulu", time_zone_id: "Pacific/Honolulu" },
        { name: "Sydney", time_zone_id: "Australia/Sydney" },
        { name: "Auckland", time_zone_id: "Pacific/Auckland" },
    ];

    private static list_zone_ids: string[] | undefined = undefined;
    private static list_named_zones: NamedZone[] | undefined = undefined;

    /**
     * The cities time zones are named after whose name or identifier holds
     * the query, those whose name starts with it first.
     *
     * @param query - what the user typed
     * @returns the cities, at most `CITY_RESULT_LIMIT`
     */
    static cities(query: string): WorldClockCity[] {
        const trimmed = query.trim().toLowerCase();
        if (trimmed === "") {
            return [];
        }
        const list_matches = [
            ...TimeZoneSearch.LIST_COMMON_CITIES,
            ...TimeZoneSearch.zone_ids().map((time_zone_id: string) => WorldClock.city_for_zone(time_zone_id)),
        ].filter((city: WorldClockCity) =>
            city.name.toLowerCase().includes(trimmed) || city.time_zone_id.toLowerCase().includes(trimmed));
        const list_prefixed = list_matches.filter((city: WorldClockCity) => city.name.toLowerCase().startsWith(trimmed));
        const list_rest = list_matches.filter((city: WorldClockCity) => !list_prefixed.includes(city));
        return TimeZoneSearch.unique([...list_prefixed, ...list_rest]).slice(0, TimeZoneSearch.CITY_RESULT_LIMIT);
    }

    /**
     * The zones a query names as zones rather than cities: an offset, an
     * abbreviation or a zone's name, the exact ones first.
     *
     * @param query - what the user typed
     * @returns the zones as clock entries named for the zone, at most `ZONE_RESULT_LIMIT`
     */
    static zones(query: string): WorldClockCity[] {
        const trimmed = query.trim();
        if (trimmed === "") {
            return [];
        }
        const list_matches: WorldClockCity[] = [];
        const offset = TimeZoneSearch.offset_match(trimmed);
        if (offset !== undefined) {
            list_matches.push(offset);
        }
        const upper = trimmed.toUpperCase();
        const lower = trimmed.toLowerCase();
        const list_zones = TimeZoneSearch.named_zones();
        const list_abbreviated = list_zones
            .filter((zone: NamedZone) => zone.abbreviation !== "" && zone.abbreviation.startsWith(upper))
            .sort((a: NamedZone, b: NamedZone) =>
                Number(b.abbreviation === upper) - Number(a.abbreviation === upper)
                || a.abbreviation.localeCompare(b.abbreviation));
        const list_named = list_zones
            .filter((zone: NamedZone) => zone.name.toLowerCase().includes(lower))
            .sort((a: NamedZone, b: NamedZone) =>
                Number(b.name.toLowerCase().startsWith(lower)) - Number(a.name.toLowerCase().startsWith(lower))
                || a.name.localeCompare(b.name));
        for (const zone of [...list_abbreviated, ...list_named]) {
            list_matches.push({ name: zone.name, time_zone_id: zone.time_zone_id });
        }
        const set_names = new Set<string>();
        return list_matches.filter((city: WorldClockCity) => {
            const is_new = !set_names.has(city.name);
            set_names.add(city.name);
            return is_new;
        }).slice(0, TimeZoneSearch.ZONE_RESULT_LIMIT);
    }

    private static offset_match(query: string): WorldClockCity | undefined {
        const upper = query.toUpperCase().replaceAll(" ", "");
        if (upper === "Z" || upper === "UTC" || upper === "GMT") {
            return { name: TimeZoneSearch.UTC_NAME, time_zone_id: "UTC" };
        }
        const match = TimeZoneSearch.OFFSET_PATTERN.exec(upper);
        if (match === null) {
            return undefined;
        }
        const [, sign, hours_text, minutes_text] = match;
        const hours = Number(hours_text);
        const minutes = Number(minutes_text ?? "0");
        if (hours > TimeZoneSearch.MAXIMUM_OFFSET_HOURS || minutes >= 60) {
            return undefined;
        }
        const total = (hours * 60 + minutes) * (sign === "-" ? -1 : 1);
        if (total === 0) {
            return { name: TimeZoneSearch.UTC_NAME, time_zone_id: "UTC" };
        }
        const name = minutes === 0
            ? `${TimeZoneSearch.UTC_NAME}${sign}${hours}`
            : `${TimeZoneSearch.UTC_NAME}${sign}${hours}:${String(minutes).padStart(2, "0")}`;
        return { name, time_zone_id: WorldClock.fixed_offset_id(total) };
    }

    private static zone_ids(): string[] {
        if (TimeZoneSearch.list_zone_ids === undefined) {
            TimeZoneSearch.list_zone_ids = typeof Intl.supportedValuesOf === "function"
                ? Intl.supportedValuesOf("timeZone").filter((time_zone_id: string) => time_zone_id.includes("/"))
                : TimeZoneSearch.LIST_COMMON_CITIES.map((city: WorldClockCity) => city.time_zone_id);
        }
        return TimeZoneSearch.list_zone_ids;
    }

    private static named_zones(): NamedZone[] {
        if (TimeZoneSearch.list_named_zones === undefined) {
            const now = new Date();
            TimeZoneSearch.list_named_zones = TimeZoneSearch.zone_ids().map((time_zone_id: string) => {
                const abbreviation = TimeZoneSearch.zone_part(time_zone_id, "short", now);
                return {
                    time_zone_id,
                    name: TimeZoneSearch.zone_part(time_zone_id, "longGeneric", now),
                    abbreviation: /^(GMT|UTC)[+-]/.test(abbreviation) ? "" : abbreviation,
                };
            }).filter((zone: NamedZone) => zone.name !== "" && !/^GMT[+-]/.test(zone.name));
        }
        return TimeZoneSearch.list_named_zones;
    }

    private static zone_part(time_zone_id: string, style: "short" | "longGeneric", date: Date): string {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: time_zone_id,
            timeZoneName: style,
        }).formatToParts(date);
        return parts.find((part: Intl.DateTimeFormatPart) => part.type === "timeZoneName")?.value ?? "";
    }

    private static unique(list_cities: WorldClockCity[]): WorldClockCity[] {
        const set_seen = new Set<string>();
        return list_cities.filter((city: WorldClockCity) => {
            const key = `${city.name}|${city.time_zone_id}`;
            const is_new = !set_seen.has(key);
            set_seen.add(key);
            return is_new;
        });
    }
}
