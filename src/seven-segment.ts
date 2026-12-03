/** The segments of a digit's cell. */
export type Segment = "top" | "top_right" | "bottom_right" | "bottom" | "bottom_left" | "top_left" | "middle";

/** A point of a segment's outline, before the display leans. */
export interface SegmentPoint {
    x: number;
    y: number;
}

/**
 * Digits drawn as a seven-segment display, as RollRook's own clocks draw
 * them: slanted cells of hexagonal segments, unlit segments faintly showing
 * in the lit color, colons whose lit dots blink with the seconds, and in the
 * dark theme a glow around what is lit.
 */
export class SevenSegment {
    /** Every segment of a digit, in drawing order. */
    static readonly LIST_SEGMENTS: readonly Segment[] = [
        "top",
        "top_right",
        "bottom_right",
        "bottom",
        "bottom_left",
        "top_left",
        "middle",
    ];

    /** The segments each digit lights. */
    static readonly map_digit_segments: Record<string, readonly Segment[]> = {
        "0": ["top", "top_right", "bottom_right", "bottom", "bottom_left", "top_left"],
        "1": ["top_right", "bottom_right"],
        "2": ["top", "top_right", "middle", "bottom_left", "bottom"],
        "3": ["top", "top_right", "middle", "bottom_right", "bottom"],
        "4": ["top_left", "middle", "top_right", "bottom_right"],
        "5": ["top", "top_left", "middle", "bottom_right", "bottom"],
        "6": ["top", "top_left", "middle", "bottom_left", "bottom_right", "bottom"],
        "7": ["top", "top_right", "bottom_right"],
        "8": ["top", "top_right", "bottom_right", "bottom", "bottom_left", "top_left", "middle"],
        "9": ["top", "top_right", "bottom_right", "bottom", "top_left", "middle"],
    };

    /** A digit's width, as a share of its height. */
    static readonly WIDTH_RATIO = 0.58;

    /** A segment's thickness, as a share of the height. */
    static readonly THICKNESS_RATIO = 0.115;

    /** The thinnest a segment gets, so small displays stay legible. */
    static readonly MINIMUM_THICKNESS = 1.1;

    /** The space between cells, as a share of the height. */
    static readonly SPACING_RATIO = 0.2;

    /** A colon's cell width, as a share of the height. */
    static readonly COLON_WIDTH_RATIO = 0.26;

    /** How far the display leans, as a share of its height. */
    static readonly SLANT = 0.08;

    /** The gap where two segments meet, as a share of the thickness. */
    static readonly GAP_RATIO = 0.3;

    /** The heights of a colon's two dots, as shares of the height. */
    static readonly LIST_COLON_HEIGHTS = [0.32, 0.7];

    /** The period of the colons' blink: lit for one second, dark for the next. */
    static readonly BLINK_PERIOD_MS = 2000;

    private static readonly SVG_NAMESPACE = "http://www.w3.org/2000/svg";

    private readonly digit_height: number;

    /**
     * @param digit_height - a digit's height in points
     */
    constructor(digit_height: number) {
        this.digit_height = digit_height;
    }

    /**
     * The width some text takes, without its glow.
     *
     * @param text - digits and colons
     * @returns the width in points
     */
    width_of(text: string): number {
        const list_widths = [...text].map((character: string) => character === ":" ? this.colon_width() : this.digit_width());
        const spacing = this.digit_height * SevenSegment.SPACING_RATIO * Math.max(list_widths.length - 1, 0);
        return list_widths.reduce((total: number, width: number) => total + width, 0)
            + spacing
            + SevenSegment.SLANT * this.digit_height;
    }

    /**
     * Draw text as an SVG the size of the display; the glow spills outside it.
     *
     * @param text - digits and colons, as "09:41"
     * @returns the drawing, its lit, unlit and colon layers classed `segment-lit`, `segment-unlit` and `segment-colons`
     */
    render(text: string): SVGSVGElement {
        const list_lit: string[] = [];
        const list_unlit: string[] = [];
        const list_colons: string[] = [];
        const spacing = this.digit_height * SevenSegment.SPACING_RATIO;
        let x = 0;
        for (const character of text) {
            if (character === ":") {
                list_colons.push(...this.colon_paths(x));
                x += this.colon_width() + spacing;
                continue;
            }
            const set_lit = new Set(SevenSegment.map_digit_segments[character] ?? []);
            for (const segment of SevenSegment.LIST_SEGMENTS) {
                (set_lit.has(segment) ? list_lit : list_unlit).push(this.segment_path(segment, x));
            }
            x += this.digit_width() + spacing;
        }
        const width = this.width_of(text);
        const svg = document.createElementNS(SevenSegment.SVG_NAMESPACE, "svg");
        svg.setAttribute("width", width.toFixed(2));
        svg.setAttribute("height", String(this.digit_height));
        svg.setAttribute("viewBox", `0 0 ${width.toFixed(3)} ${this.digit_height}`);
        svg.setAttribute("class", "seven-segment");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", text);
        svg.append(
            SevenSegment.path_element("segment-unlit", list_unlit.join(" ") + " " + list_colons.join(" ")),
            SevenSegment.path_element("segment-lit", list_lit.join(" ")),
            SevenSegment.path_element("segment-colons", list_colons.join(" ")),
        );
        return svg;
    }

    /**
     * The delay that starts the colons' blink on an even second of the wall clock.
     *
     * @param now_ms - the time now, in milliseconds since the epoch
     * @returns a negative CSS animation delay, in milliseconds
     */
    static blink_delay_ms(now_ms: number): number {
        return -(now_ms % SevenSegment.BLINK_PERIOD_MS);
    }

    private digit_width(): number {
        return this.digit_height * SevenSegment.WIDTH_RATIO;
    }

    private colon_width(): number {
        return this.digit_height * SevenSegment.COLON_WIDTH_RATIO;
    }

    private thickness(): number {
        return Math.max(this.digit_height * SevenSegment.THICKNESS_RATIO, SevenSegment.MINIMUM_THICKNESS);
    }

    private colon_paths(origin_x: number): string[] {
        const size = this.thickness();
        const center_x = origin_x + this.colon_width() / 2;
        const radius = size * 0.25;
        return SevenSegment.LIST_COLON_HEIGHTS.map((ratio: number) => {
            const left = center_x - size / 2;
            const top = this.digit_height * ratio - size / 2;
            return this.outline([
                { x: left + radius, y: top },
                { x: left + size - radius, y: top },
                { x: left + size, y: top + radius },
                { x: left + size, y: top + size - radius },
                { x: left + size - radius, y: top + size },
                { x: left + radius, y: top + size },
                { x: left, y: top + size - radius },
                { x: left, y: top + radius },
            ]);
        });
    }

    private segment_path(segment: Segment, origin_x: number): string {
        const half = this.thickness() / 2;
        const gap = this.thickness() * SevenSegment.GAP_RATIO;
        const left = origin_x + half;
        const right = origin_x + this.digit_width() - half;
        const top = half;
        const middle = this.digit_height / 2;
        const bottom = this.digit_height - half;
        switch (segment) {
            case "top":
                return this.horizontal({ from_x: left, to_x: right, y: top, gap });
            case "middle":
                return this.horizontal({ from_x: left, to_x: right, y: middle, gap });
            case "bottom":
                return this.horizontal({ from_x: left, to_x: right, y: bottom, gap });
            case "top_left":
                return this.vertical({ from_y: top, to_y: middle, x: left, gap });
            case "top_right":
                return this.vertical({ from_y: top, to_y: middle, x: right, gap });
            case "bottom_left":
                return this.vertical({ from_y: middle, to_y: bottom, x: left, gap });
            case "bottom_right":
                return this.vertical({ from_y: middle, to_y: bottom, x: right, gap });
        }
    }

    private horizontal(span: { from_x: number; to_x: number; y: number; gap: number }): string {
        const half = this.thickness() / 2;
        const start = span.from_x + span.gap;
        const end = span.to_x - span.gap;
        return this.outline([
            { x: start, y: span.y },
            { x: start + half, y: span.y - half },
            { x: end - half, y: span.y - half },
            { x: end, y: span.y },
            { x: end - half, y: span.y + half },
            { x: start + half, y: span.y + half },
        ]);
    }

    private vertical(span: { from_y: number; to_y: number; x: number; gap: number }): string {
        const half = this.thickness() / 2;
        const start = span.from_y + span.gap;
        const end = span.to_y - span.gap;
        return this.outline([
            { x: span.x, y: start },
            { x: span.x + half, y: start + half },
            { x: span.x + half, y: end - half },
            { x: span.x, y: end },
            { x: span.x - half, y: end - half },
            { x: span.x - half, y: start + half },
        ]);
    }

    private outline(list_points: SegmentPoint[]): string {
        const lean = SevenSegment.SLANT * this.digit_height;
        const list_commands = list_points.map((point: SegmentPoint, index: number) => {
            const x = point.x - SevenSegment.SLANT * point.y + lean;
            return `${index === 0 ? "M" : "L"}${x.toFixed(3)} ${point.y.toFixed(3)}`;
        });
        return `${list_commands.join(" ")} Z`;
    }

    private static path_element(class_name: string, d: string): SVGPathElement {
        const path = document.createElementNS(SevenSegment.SVG_NAMESPACE, "path");
        path.setAttribute("class", class_name);
        path.setAttribute("d", d);
        return path;
    }
}
