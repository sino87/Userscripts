# YouTube UI Enhancer

English | [日本語](README.ja.md)

A userscript for desktop YouTube that adjusts video and Shorts columns, rearranges video action buttons, and hides unwanted elements such as related videos, products, and end screen recommendations.

## Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. On GitHub, open [YouTube UI Enhancer.user.js](YouTube%20UI%20Enhancer.user.js) and click **Raw**, then **Install** in Tampermonkey.
3. Reload YouTube.

## Settings

Open **… (More actions)** below a video and choose **YouTube UI Enhancer**. You can also choose **Open settings…** from Tampermonkey’s menu.

![Settings for columns, Shorts, related videos, live chat, and other elements](images/settings.en.png)

Changes are saved automatically. Choose 1–12 columns, or leave a field blank to use YouTube’s default.

The default settings preserve YouTube’s standard appearance.

Drag the dialog title to move it, or use the bottom-right handle to resize it. Its position and size are saved.

The settings use Japanese when YouTube’s display language is Japanese, and English otherwise.

## Rearrange video action buttons

Open **Configure video action buttons →** in settings, then drag buttons to change their order or location. Drop a button outside both **Button bar** and **More actions** to hide it.

![Example arrangement of buttons in Button bar, More actions, and Hidden](images/action-buttons.en.png)

Available buttons vary by video. Channel icons, channel names, subscription buttons, and notification controls are excluded.

**More** can be placed in the button bar or hidden. If hidden, open settings from Tampermonkey’s menu.

## What each setting affects

| Setting or page | Behavior |
| --- | --- |
| You page | History and library playlists use **Video columns**. Shorts shelves on this page are excluded from **Hide Shorts shelves**. |
| Auto-expand Shorts shelves | Automatically clicks **Show more** once in each visible Shorts shelf. |
| Hover previews | Disable previews or hide only their captions on the home page, in search results, and among related videos. |
| Mixes | Target automatically generated playlists on the home page, among related videos, and in recommendations after playback. |
| Products | Hide product lists, product tags, and shopping panels in videos, Shorts, and feeds. |
| Related videos | Hide the list and **More videos** button, and collapse right-side space that isn’t needed for chat or other panels. |
| End screen cards | Hide recommendations and subscribe icons overlaid near the end of a video. |
| Recommendations after playback | Hide the recommendation grid inside the player after a video ends. |
| Gemini | Hiding it in the button editor also hides its entry points in the right rail, player, and description. |
| Live chat | Hide author avatars and names independently in live chat and replays, including pinned messages and Super Chats. |

## License

MIT licensed. Based on [Michaelsoft’s script](https://greasyfork.org/en/scripts/533654-youtube-ui-enhancer-resize-thumbnails-customize-layout), modified by sino.
