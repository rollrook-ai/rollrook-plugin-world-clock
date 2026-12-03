# rollrook-plugin-world-clock

The world clock along RollRook's footbar: the time in the cities you choose, on a seven-segment display, with a picker to add, remove and reorder them. It ships built into RollRook as `rollrook.world-clock`, and is open source as an example of a plugin with a footbar view, a popover and a setting.

## Usage

    npm install
    npm run dev        # the views in a browser, against the SDK's mock host
    npm run build      # dist/, the plugin folder RollRook loads
    npm run pack       # rollrook.world-clock-1.0.0.rrplugin

It depends on [@rollrook/sdk](https://github.com/rollrook-ai/rollrook-sdk) and its command line through `file:../rollrook-sdk/...`, so a checkout of the SDK must sit beside this one; once the SDK is published to npm, these become ordinary version ranges.

See the SDK's [protocol](https://github.com/rollrook-ai/rollrook-sdk/blob/main/docs/protocol.md) for how views, settings and the bridge work.
