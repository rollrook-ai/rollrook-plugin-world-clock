import type { JsonValue } from "@rollrook/sdk";
import { describe, expect, it } from "vitest";
import { SevenSegment } from "../src/seven-segment.js";
import { TimeZoneSearch } from "../src/time-zone-search.js";
import { WorldClock } from "../src/world-clock.js";

describe("WorldClock", () => {
    const moment = new Date("2026-12-03T01:30:00Z");

    it("reads the cities setting and writes it back", () => {
        const raw: JsonValue = [{ name: "Shanghai", timeZoneId: "Asia/Shanghai" }, { name: 3 }, "x"];
        const list_cities = WorldClock.parse_cities(raw);
        expect(list_cities).toEqual([{ name: "Shanghai", time_zone_id: "Asia/Shanghai" }]);
        expect(WorldClock.to_setting(list_cities)).toEqual([{ name: "Shanghai", timeZoneId: "Asia/Shanghai" }]);
        expect(WorldClock.parse_cities(undefined)).toEqual([]);
    });

    it("tells a zone's time, weekday and date", () => {
        const time = WorldClock.zoned("Asia/Shanghai", moment);
        expect(time).toBeDefined();
        if (time === undefined) {
            return;
        }
        expect(WorldClock.clock_text(time)).toBe("09:30");
        expect(WorldClock.weekday_text(time)).toBe("Thu");
        expect(WorldClock.date_text(time)).toBe("2026-12-03");
        const los_angeles = WorldClock.zoned("America/Los_Angeles", moment);
        expect(los_angeles === undefined ? "" : WorldClock.clock_text(los_angeles)).toBe("17:30");
    });

    it("handles fixed offsets and unknown zones", () => {
        expect(WorldClock.fixed_offset_minutes("GMT+0530")).toBe(330);
        expect(WorldClock.fixed_offset_minutes("UTC")).toBe(0);
        expect(WorldClock.fixed_offset_id(-330)).toBe("GMT-0530");
        const time = WorldClock.zoned("GMT+0530", moment);
        expect(time === undefined ? "" : WorldClock.clock_text(time)).toBe("07:00");
        expect(WorldClock.zone_name("GMT+0530", moment)).toBe("Fixed offset");
        expect(WorldClock.zoned("Mars/Olympus", moment)).toBeUndefined();
    });

    it("writes day offsets with a true minus", () => {
        expect(WorldClock.day_offset_text(1)).toBe("+1d");
        expect(WorldClock.day_offset_text(-1)).toBe("−1d");
    });

    it("names a zone's city", () => {
        expect(WorldClock.city_for_zone("America/Los_Angeles")).toEqual({
            name: "Los Angeles",
            time_zone_id: "America/Los_Angeles",
        });
    });
});

describe("TimeZoneSearch", () => {
    it("finds cities by name, those starting with the query first", () => {
        const list_cities = TimeZoneSearch.cities("lon");
        expect(list_cities[0]?.name).toBe("London");
    });

    it("reads offsets as fixed zones", () => {
        expect(TimeZoneSearch.zones("UTC+8")[0]).toEqual({ name: "UTC+8", time_zone_id: "GMT+0800" });
        expect(TimeZoneSearch.zones("gmt-5:30")[0]).toEqual({ name: "UTC-5:30", time_zone_id: "GMT-0530" });
        expect(TimeZoneSearch.zones("Z")[0]).toEqual({ name: "UTC", time_zone_id: "UTC" });
        expect(TimeZoneSearch.zones("UTC+15")).not.toContainEqual(expect.objectContaining({ name: "UTC+15" }));
    });

    it("finds zones by generic name", () => {
        expect(TimeZoneSearch.zones("Pacific Time").map((zone) => zone.name)).toContain("Pacific Time");
    });
});

describe("SevenSegment", () => {
    it("measures text as the native display does", () => {
        const display = new SevenSegment(9);
        const digit = 9 * 0.58;
        const colon = 9 * 0.26;
        expect(display.width_of("09:41")).toBeCloseTo(digit * 4 + colon + 9 * 0.2 * 4 + 9 * 0.08, 5);
    });

    it("lights a digit's segments and leaves the rest faint", () => {
        const svg = new SevenSegment(9).render("1");
        const lit = svg.querySelector(".segment-lit")?.getAttribute("d") ?? "";
        const unlit = svg.querySelector(".segment-unlit")?.getAttribute("d") ?? "";
        expect(lit.match(/Z/g)).toHaveLength(2);
        expect(unlit.match(/Z/g)).toHaveLength(5);
    });

    it("starts the blink on an even second", () => {
        expect(SevenSegment.blink_delay_ms(10_500)).toBe(-500);
        expect(SevenSegment.blink_delay_ms(11_250)).toBe(-1250);
    });
});
