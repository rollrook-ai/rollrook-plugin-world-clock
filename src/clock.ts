import "@rollrook-ai/sdk/theme.css";
import "./clock.css";
import { SegmentDisplay, events, settings, theme, ui } from "@rollrook-ai/sdk";
import type { SettingValues } from "@rollrook-ai/sdk";
import manifest from "../rollrook-plugin.json";
import { WorldClock } from "./world-clock.js";
import type { WorldClockCity } from "./world-clock.js";

if (import.meta.env.DEV) {
    const { MockHost } = await import("@rollrook-ai/sdk/mock");
    MockHost.install({ manifest });
}

/**
 * The time in each chosen city on one line, as RollRook's footbar shows it:
 * the city, a 24-hour seven-segment clock whose colon blinks with the
 * seconds, the weekday, and how many days it is ahead of or behind here when
 * that differs; a hairline between cities, and the zone and full date in
 * each city's tooltip. A click opens the city picker.
 */
class FootbarClock {
    static readonly DIGIT_HEIGHT = 9;
    static readonly POPOVER_VIEW_ID = "cities";
    static readonly MINUTE_MS = 60_000;
    /** A little past the minute, so the new minute has surely begun. */
    static readonly TICK_MARGIN_MS = 20;
    /** The smallest the line is scaled to when the cities do not fit even without weekdays. */
    static readonly MIN_ZOOM = 0.6;
    static readonly COMPACT_CLASS = "is-compact";

    private list_cities: WorldClockCity[] = [];
    private tick_timer: ReturnType<typeof setTimeout> | undefined = undefined;
    private reported_width = 0;
    private readonly root = FootbarClock.element("clock");
    private readonly display = new SegmentDisplay({ digit_height: FootbarClock.DIGIT_HEIGHT, is_blinking: true });

    async start(): Promise<void> {
        theme.follow();
        this.list_cities = WorldClock.parse_cities((await settings.get())[WorldClock.SETTING_KEY]);
        events.on("settings.changed", (map_values: SettingValues) => {
            this.list_cities = WorldClock.parse_cities(map_values[WorldClock.SETTING_KEY]);
            this.render();
        });
        events.on("visibility", (change) => {
            if (change.is_shown) {
                this.render();
            } else {
                clearTimeout(this.tick_timer);
            }
        });
        this.root.addEventListener("click", () => this.open_picker());
        this.root.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                this.open_picker();
            }
        });
        new ResizeObserver(() => this.fit()).observe(this.root);
        new ResizeObserver(() => this.fit()).observe(document.documentElement);
        this.render();
    }

    private render(): void {
        const now = new Date();
        const list_children: Element[] = [];
        for (const city of this.list_cities) {
            const time = WorldClock.zoned(city.time_zone_id, now);
            if (time === undefined) {
                continue;
            }
            if (list_children.length > 0) {
                const separator = document.createElement("span");
                separator.className = "separator";
                list_children.push(separator);
            }
            const item = document.createElement("span");
            item.className = "city";
            item.title = `${city.name}, ${WorldClock.zone_name(city.time_zone_id, now)}, ${WorldClock.date_text(time)}`;
            const name = document.createElement("span");
            name.className = "city-name";
            name.textContent = city.name;
            const weekday = document.createElement("span");
            weekday.className = "weekday";
            weekday.textContent = WorldClock.weekday_text(time);
            item.append(name, this.display.render(WorldClock.clock_text(time)), weekday);
            const day_offset = WorldClock.day_offset(time, now);
            if (day_offset !== 0) {
                const offset = document.createElement("span");
                offset.className = "day-offset";
                offset.textContent = WorldClock.day_offset_text(day_offset);
                item.append(offset);
            }
            list_children.push(item);
        }
        if (list_children.length === 0) {
            list_children.push(FootbarClock.empty_glyph());
        }
        this.root.replaceChildren(...list_children);
        this.root.title = list_children.length === 1 && this.list_cities.length === 0 ? "Add a city to the world clock" : "";
        this.schedule_tick(now);
        this.fit();
    }

    private schedule_tick(now: Date): void {
        clearTimeout(this.tick_timer);
        const until_next_minute = FootbarClock.MINUTE_MS - (now.getTime() % FootbarClock.MINUTE_MS);
        this.tick_timer = setTimeout(() => this.render(), until_next_minute + FootbarClock.TICK_MARGIN_MS);
    }

    /**
     * Ask the footbar for the line's full width, and fit it into the room given: without weekdays and
     * with tighter gaps first, then scaled down, so every city stays in sight.
     */
    private fit(): void {
        this.root.classList.remove(FootbarClock.COMPACT_CLASS);
        this.root.style.zoom = "";
        const natural_width = Math.ceil(this.root.getBoundingClientRect().width);
        const room = document.documentElement.clientWidth;
        if (natural_width > room) {
            this.root.classList.add(FootbarClock.COMPACT_CLASS);
            const compact_width = this.root.getBoundingClientRect().width;
            if (compact_width > room) {
                this.root.style.zoom = String(Math.max(FootbarClock.MIN_ZOOM, room / compact_width));
            }
        }
        if (natural_width > 0 && natural_width !== this.reported_width) {
            this.reported_width = natural_width;
            ui.width(natural_width).catch((err: unknown) => console.error(err));
        }
    }

    private open_picker(): void {
        ui.popover(FootbarClock.POPOVER_VIEW_ID).catch((err: unknown) => console.error(err));
    }

    private static empty_glyph(): Element {
        const glyph = document.createElement("span");
        glyph.className = "empty";
        glyph.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.3 1.4"/></svg>`;
        return glyph;
    }

    private static element(id: string): HTMLElement {
        const found = document.getElementById(id);
        if (found === null) {
            throw new Error(`the page has no #${id}`);
        }
        return found;
    }
}

await new FootbarClock().start();
