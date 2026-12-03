import { events, settings, system, theme, ui } from "@rollrook/sdk";
import type { City, SettingValues } from "@rollrook/sdk";
import { TimeZoneSearch } from "./time-zone-search.js";
import { WorldClock } from "./world-clock.js";
import type { WorldClockCity } from "./world-clock.js";

/** Where the editor shows: the popover the footbar clock opens, or the plugin's pane in Settings. */
export type EditorPlace = "popover" | "settings";

/** What a search result row stands for. */
export type ResultKind = "city" | "zone";

/** One row of the search results. */
export interface SearchResult {
    kind: ResultKind;
    city: WorldClockCity;
}

/**
 * The world clock's city editor, in the popover the footbar clock opens and
 * in the plugin's pane in Settings: the chosen cities in order, to drag or
 * move with Option-arrow keys and remove, and a search over the Mac's cities
 * and Apple Maps' places, offsets, abbreviations and zone names to add more.
 * Every change is saved to the `cities` setting, which the clock follows.
 */
export class CityEditor {
    static readonly ROW_MOVE_MS = 200;
    static readonly ROW_LEAVE_MS = 180;
    static readonly MINUTE_MS = 60_000;
    static readonly COMMON_TITLE = "Common Cities";
    static readonly RESULTS_TITLE = "Results";
    /** How long typing pauses before the search runs. */
    static readonly SEARCH_DELAY_MS = 150;
    /** The tallest a settings pane grows. */
    static readonly MAX_HEIGHT = 800;

    private static readonly GRIP_ICON = `<svg viewBox="0 0 10 14" aria-hidden="true"><circle cx="3" cy="3" r="1.1"/><circle cx="7" cy="3" r="1.1"/><circle cx="3" cy="7" r="1.1"/><circle cx="7" cy="7" r="1.1"/><circle cx="3" cy="11" r="1.1"/><circle cx="7" cy="11" r="1.1"/></svg>`;
    private static readonly MINUS_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M5.2 8h5.6"/></svg>`;
    private static readonly PLUS_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M5.2 8h5.6M8 5.2v5.6"/></svg>`;
    private static readonly PIN_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14.2s4.6-4.1 4.6-7.6a4.6 4.6 0 0 0-9.2 0c0 3.5 4.6 7.6 4.6 7.6Z"/><circle cx="8" cy="6.6" r="1.6"/></svg>`;
    private static readonly CLOCK_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.3 1.4"/></svg>`;

    private list_cities: WorldClockCity[] = [];
    private list_results: SearchResult[] = [];
    private selected_index = -1;
    private added_city: WorldClockCity | undefined = undefined;
    private minute_timer: ReturnType<typeof setTimeout> | undefined = undefined;
    private readonly city_list = CityEditor.element("cities");
    private readonly query = CityEditor.input("query");
    private readonly results_title = CityEditor.element("results-title");
    private readonly result_list = CityEditor.element("result-list");
    private readonly place: EditorPlace;
    private list_found_cities: City[] = [];
    private search_timer: ReturnType<typeof setTimeout> | undefined = undefined;
    private search_count = 0;
    private reported_height = 0;

    /**
     * @param place - where the editor shows
     */
    constructor(place: EditorPlace) {
        this.place = place;
        document.body.classList.add(`is-${place}`);
    }

    /** Load the cities, follow their setting and start taking input. */
    async start(): Promise<void> {
        theme.follow();
        this.list_cities = WorldClock.parse_cities((await settings.get())[WorldClock.SETTING_KEY]);
        events.on("settings.changed", (map_values: SettingValues) => {
            const list_cities = WorldClock.parse_cities(map_values[WorldClock.SETTING_KEY]);
            if (JSON.stringify(list_cities) !== JSON.stringify(this.list_cities)) {
                this.list_cities = list_cities;
                this.render_cities();
                this.render_results();
            }
        });
        events.on("visibility", (change) => {
            if (change.is_shown) {
                this.render_cities();
                if (this.place === "popover") {
                    this.query.focus();
                }
            }
        });
        this.query.addEventListener("input", () => {
            this.selected_index = -1;
            this.search();
        });
        this.query.addEventListener("keydown", (event: KeyboardEvent) => this.search_key(event));
        document.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Escape" && this.query.value === "" && this.place === "popover") {
                ui.close_popover().catch((err: unknown) => console.error(err));
            }
        });
        if (this.place === "settings") {
            new ResizeObserver(() => this.report_height()).observe(document.body);
        }
        this.render_cities();
        this.render_results();
        if (this.place === "popover") {
            this.query.focus();
        }
    }

    private search(): void {
        clearTimeout(this.search_timer);
        const text = this.query.value.trim();
        this.search_count += 1;
        const search_number = this.search_count;
        if (text === "") {
            this.list_found_cities = [];
            this.render_results();
            return;
        }
        this.search_timer = setTimeout(() => {
            system.search_cities(text).then((list_cities: City[]) => {
                if (search_number === this.search_count) {
                    this.list_found_cities = list_cities;
                    this.render_results();
                }
            }, (err: unknown) => console.error(err));
        }, CityEditor.SEARCH_DELAY_MS);
        this.render_results();
    }

    private report_height(): void {
        const height = Math.min(Math.ceil(document.body.scrollHeight), CityEditor.MAX_HEIGHT);
        if (height > 0 && height !== this.reported_height) {
            this.reported_height = height;
            ui.height(height).catch((err: unknown) => console.error(err));
        }
    }

    private render_cities(): void {
        const map_tops = this.row_tops();
        const now = new Date();
        const list_rows: HTMLElement[] = this.list_cities.map((city: WorldClockCity, index: number) => this.city_row(city, index, now));
        if (list_rows.length === 0) {
            const empty = document.createElement("li");
            empty.className = "empty-cities";
            empty.textContent = "No cities";
            list_rows.push(empty);
        }
        this.city_list.replaceChildren(...list_rows);
        this.animate_moves(map_tops);
        this.schedule_minute(now);
    }

    private city_row(city: WorldClockCity, index: number, now: Date): HTMLElement {
        const row = document.createElement("li");
        row.className = "city-row";
        row.tabIndex = 0;
        row.dataset["key"] = CityEditor.key(city);
        row.setAttribute("aria-label", city.name);
        if (this.added_city !== undefined && WorldClock.is_same(this.added_city, city)) {
            row.classList.add("is-new");
            this.added_city = undefined;
            requestAnimationFrame(() => row.scrollIntoView({ block: "nearest", behavior: "smooth" }));
        }
        const handle = document.createElement("span");
        handle.className = "handle";
        handle.innerHTML = CityEditor.GRIP_ICON;
        handle.addEventListener("pointerdown", (event: PointerEvent) => this.start_drag(event, row));
        const text = document.createElement("span");
        text.className = "city-text";
        const name = document.createElement("span");
        name.className = "city-name";
        name.textContent = city.name;
        const zone = document.createElement("span");
        zone.className = "city-zone";
        zone.textContent = CityEditor.zone_detail(city.time_zone_id);
        text.append(name, zone);
        const time = document.createElement("span");
        time.className = "city-time";
        const zoned = WorldClock.zoned(city.time_zone_id, now);
        time.textContent = zoned === undefined ? "" : WorldClock.clock_text(zoned);
        const remove = document.createElement("button");
        remove.className = "icon-button";
        remove.type = "button";
        remove.title = `Remove ${city.name}`;
        remove.innerHTML = CityEditor.MINUS_ICON;
        remove.addEventListener("click", () => this.remove(index, row));
        row.append(handle, text, time, remove);
        row.addEventListener("keydown", (event: KeyboardEvent) => this.row_key(event, index, row));
        return row;
    }

    private row_key(event: KeyboardEvent, index: number, row: HTMLElement): void {
        if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            event.preventDefault();
            const target_index = index + (event.key === "ArrowUp" ? -1 : 1);
            if (target_index >= 0 && target_index < this.list_cities.length) {
                this.move(index, target_index);
                this.focus_row(target_index);
            }
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            this.focus_row(index + (event.key === "ArrowUp" ? -1 : 1));
        } else if (event.key === "Backspace" || event.key === "Delete") {
            event.preventDefault();
            this.remove(index, row);
        }
    }

    private focus_row(index: number): void {
        const row = this.city_list.children[index];
        if (row instanceof HTMLElement) {
            row.focus();
        }
    }

    private start_drag(event: PointerEvent, row: HTMLElement): void {
        if (event.button !== 0 || this.list_cities.length < 2) {
            return;
        }
        event.preventDefault();
        const handle = event.currentTarget;
        if (!(handle instanceof HTMLElement)) {
            return;
        }
        handle.setPointerCapture(event.pointerId);
        const list_rows = [...this.city_list.children].filter((child: Element) => child instanceof HTMLElement);
        const from_index = list_rows.indexOf(row);
        const row_height = row.getBoundingClientRect().height;
        const start_y = event.clientY;
        let to_index = from_index;
        row.classList.add("is-dragging");
        for (const other of list_rows) {
            if (other !== row) {
                other.style.transition = `transform ${CityEditor.ROW_MOVE_MS}ms var(--rr-ease)`;
            }
        }
        const on_move = (move_event: PointerEvent): void => {
            const min_offset = -from_index * row_height;
            const max_offset = (list_rows.length - 1 - from_index) * row_height;
            const offset = Math.min(Math.max(move_event.clientY - start_y, min_offset), max_offset);
            row.style.transform = `translateY(${offset}px)`;
            to_index = Math.round(from_index + offset / row_height);
            list_rows.forEach((other: HTMLElement, index: number) => {
                if (other === row) {
                    return;
                }
                let shift = 0;
                if (index > from_index && index <= to_index) {
                    shift = -row_height;
                } else if (index < from_index && index >= to_index) {
                    shift = row_height;
                }
                other.style.transform = shift === 0 ? "" : `translateY(${shift}px)`;
            });
        };
        const on_end = (): void => {
            handle.removeEventListener("pointermove", on_move);
            handle.removeEventListener("pointerup", on_end);
            handle.removeEventListener("pointercancel", on_end);
            row.classList.remove("is-dragging");
            for (const other of list_rows) {
                other.style.transition = "";
                other.style.transform = "";
            }
            if (to_index !== from_index) {
                this.move(from_index, to_index);
            }
            this.focus_row(to_index);
        };
        handle.addEventListener("pointermove", on_move);
        handle.addEventListener("pointerup", on_end);
        handle.addEventListener("pointercancel", on_end);
    }

    private move(from_index: number, to_index: number): void {
        const list_cities = [...this.list_cities];
        const [moved] = list_cities.splice(from_index, 1);
        if (moved === undefined) {
            return;
        }
        list_cities.splice(to_index, 0, moved);
        this.save(list_cities);
    }

    private remove(index: number, row: HTMLElement): void {
        row.classList.add("is-leaving");
        setTimeout(() => {
            this.save(this.list_cities.filter((_city: WorldClockCity, city_index: number) => city_index !== index));
        }, CityEditor.ROW_LEAVE_MS);
    }

    private add(city: WorldClockCity): void {
        if (this.list_cities.some((chosen: WorldClockCity) => WorldClock.is_same(chosen, city))) {
            return;
        }
        this.added_city = city;
        this.query.value = "";
        this.selected_index = -1;
        this.list_found_cities = [];
        this.save([...this.list_cities, city]);
    }

    private save(list_cities: WorldClockCity[]): void {
        this.list_cities = list_cities;
        this.render_cities();
        this.render_results();
        settings.set(WorldClock.SETTING_KEY, WorldClock.to_setting(list_cities)).catch((err: unknown) => {
            ui.toast("The cities could not be saved").catch(() => undefined);
            console.error(err);
        });
    }

    private render_results(): void {
        const text = this.query.value.trim();
        const results = CityEditor.element("results");
        results.hidden = text === "" && this.place === "settings";
        if (text === "") {
            this.list_results = TimeZoneSearch.LIST_COMMON_CITIES.map((city: WorldClockCity) => ({ kind: "city", city }));
            this.results_title.textContent = CityEditor.COMMON_TITLE;
        } else {
            this.list_results = [
                ...this.list_found_cities.map((city: City): SearchResult => ({ kind: "city", city })),
                ...TimeZoneSearch.zones(text).map((city: WorldClockCity): SearchResult => ({ kind: "zone", city })),
            ];
            this.results_title.textContent = CityEditor.RESULTS_TITLE;
        }
        if (this.list_results.length === 0) {
            const none = document.createElement("li");
            none.className = "no-results";
            none.textContent = "No matches";
            this.result_list.replaceChildren(none);
            return;
        }
        this.result_list.replaceChildren(...this.list_results.map((result: SearchResult, index: number) => this.result_row(result, index)));
    }

    private result_row(result: SearchResult, index: number): HTMLElement {
        const is_added = this.list_cities.some((chosen: WorldClockCity) => WorldClock.is_same(chosen, result.city));
        const row = document.createElement("li");
        row.className = "result";
        row.classList.toggle("is-added", is_added);
        row.classList.toggle("is-selected", index === this.selected_index);
        const glyph = document.createElement("span");
        glyph.className = "result-glyph";
        glyph.innerHTML = result.kind === "city" ? CityEditor.PIN_ICON : CityEditor.CLOCK_ICON;
        const name = document.createElement("span");
        name.className = "result-name";
        name.textContent = result.city.name;
        const zone = document.createElement("span");
        zone.className = "result-zone";
        zone.textContent = CityEditor.zone_detail(result.city.time_zone_id);
        const add = document.createElement("button");
        add.className = "icon-button";
        add.type = "button";
        add.title = is_added ? `${result.city.name} is on the clock` : `Add ${result.city.name}`;
        add.disabled = is_added;
        add.tabIndex = -1;
        add.innerHTML = CityEditor.PLUS_ICON;
        row.append(glyph, name, zone, add);
        if (!is_added) {
            row.addEventListener("click", () => this.add(result.city));
        }
        return row;
    }

    private search_key(event: KeyboardEvent): void {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            const count = this.list_results.length;
            if (count > 0) {
                this.selected_index = (this.selected_index + step + count) % count;
                this.render_results();
                this.result_list.children[this.selected_index]?.scrollIntoView({ block: "nearest" });
            }
        } else if (event.key === "Enter") {
            const result = this.list_results[this.selected_index === -1 ? 0 : this.selected_index];
            if (result !== undefined && this.query.value.trim() !== "") {
                event.preventDefault();
                this.add(result.city);
            }
        } else if (event.key === "Escape" && this.query.value !== "") {
            event.preventDefault();
            event.stopPropagation();
            this.query.value = "";
            this.selected_index = -1;
            this.list_found_cities = [];
            this.render_results();
        }
    }

    private row_tops(): Map<string, number> {
        const map_tops = new Map<string, number>();
        for (const child of this.city_list.children) {
            if (child instanceof HTMLElement && child.dataset["key"] !== undefined) {
                map_tops.set(child.dataset["key"], child.getBoundingClientRect().top);
            }
        }
        return map_tops;
    }

    private animate_moves(map_tops: Map<string, number>): void {
        for (const child of this.city_list.children) {
            if (!(child instanceof HTMLElement) || child.dataset["key"] === undefined) {
                continue;
            }
            const before = map_tops.get(child.dataset["key"]);
            const delta = before === undefined ? 0 : before - child.getBoundingClientRect().top;
            if (delta !== 0) {
                child.animate(
                    [{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }],
                    { duration: CityEditor.ROW_MOVE_MS, easing: "cubic-bezier(0.25, 0.1, 0.25, 1)" },
                );
            }
        }
    }

    private schedule_minute(now: Date): void {
        clearTimeout(this.minute_timer);
        this.minute_timer = setTimeout(
            () => this.render_cities(),
            CityEditor.MINUTE_MS - (now.getTime() % CityEditor.MINUTE_MS) + 20,
        );
    }

    private static zone_detail(time_zone_id: string): string {
        return WorldClock.fixed_offset_minutes(time_zone_id) === undefined ? time_zone_id : WorldClock.FIXED_OFFSET_DETAIL;
    }

    private static key(city: WorldClockCity): string {
        return `${city.name}|${city.time_zone_id}`;
    }

    private static element(id: string): HTMLElement {
        const found = document.getElementById(id);
        if (found === null) {
            throw new Error(`the page has no #${id}`);
        }
        return found;
    }

    private static input(id: string): HTMLInputElement {
        const found = document.getElementById(id);
        if (!(found instanceof HTMLInputElement)) {
            throw new Error(`the page has no input #${id}`);
        }
        return found;
    }
}
