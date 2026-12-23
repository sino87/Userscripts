# StreetView-Fix-LowResolution

[日本語](./README.ja.md)

A userscript to get sharper images when Google Street View looks blurry.

## Why this exists

Sometimes Street View looks blurry with hardware acceleration on. People were reporting this back in September 2025. Turning acceleration off can clear up the images. It can also make moving around feel choppy. [Reddit thread](https://www.reddit.com/r/GoogleMaps/comments/1npge0s/why_is_street_view_so_fuzzy_now/)

Another workaround was to pick `D3D9` under **Choose ANGLE graphics backend** in the browser's flags. Chromium has since removed that option. [Chromium change](https://chromium.googlesource.com/chromium/src/gpu/%2B/d3ee82df65f54f32d7e7749bde6abd5c19f81b67)

In one Edge test, Street View loaded lower-resolution tiles (`zoom=2`) with WebGL 2 and higher-resolution tiles (`zoom=4`) with WebGL 1. The panorama and viewing angle were the same, and hardware acceleration was on both times. It's still unclear why Street View picks different tiles.

The script turns off WebGL 2 in Street View so it falls back to WebGL 1. You can keep hardware acceleration on and still get sharper images.

## Comparison

![Animated before-and-after comparison of Street View image quality](./comparison.gif)

![Blurry Street View on the left and the sharper view on the right](./comparison.png)

## License

MIT
