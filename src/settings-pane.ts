import "@rollrook-ai/sdk/theme.css";
import "./city-editor.css";
import manifest from "../rollrook-plugin.json";
import { CityEditor } from "./city-editor.js";

if (import.meta.env.DEV) {
    const { MockHost } = await import("@rollrook-ai/sdk/mock");
    MockHost.install({ manifest });
}

await new CityEditor("settings").start();
