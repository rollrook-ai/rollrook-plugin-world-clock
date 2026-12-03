# rollrook-plugin-world-clock

The world clock along RollRook's footbar: the time in the cities you choose, on a seven-segment display, with an editor to add, remove and reorder them in its Settings pane and in a popover the clock opens. It ships built into RollRook as `rollrook.world-clock`, and is open source as an example of a plugin with a footbar view, a popover, a settings view and a setting.

![The world clock along the footbar: Shanghai, London, New York and San Francisco on a seven-segment display](screenshots/footbar-light.png)

## Views

Each city shows its name, its time and its day of the week.

![The world clock along the footbar, in the dark theme](screenshots/footbar-dark.png)

Clicking the clock opens a popover with the cities, their time zones and current times; drag a city to reorder it, remove it, or search for a city or time zone to add.

![The world clock popover, in the light theme](screenshots/popover-light.png)

![The world clock popover, in the dark theme](screenshots/popover-dark.png)

The same editor sits in the plugin's pane in Settings.

![The world clock settings pane, in the light theme](screenshots/settings-light.png)

![The world clock settings pane, in the dark theme](screenshots/settings-dark.png)

## Usage

    npm install
    npm run dev        # the views in a browser, against the SDK's mock host
    npm run build      # dist/, the plugin folder RollRook loads
    npm run pack       # rollrook.world-clock-1.0.0.rrplugin

It depends on [@rollrook-ai/sdk](https://github.com/rollrook-ai/rollrook-sdk) and its command line through `file:../rollrook-sdk/...`, so a checkout of the SDK must sit beside this one; once the SDK is published to npm, these become ordinary version ranges.

See the SDK's [protocol](https://github.com/rollrook-ai/rollrook-sdk/blob/main/docs/protocol.md) for how views, settings and the bridge work.
