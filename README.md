# GIF Saver for X (Twitter)

English · [简体中文](README.zh-CN.md) · [MIT License](LICENSE)

Click **Save GIF** on an X post to download a looping GIF. Conversion runs locally in Chrome or Microsoft Edge on desktop, version 116 or later. The extension comes with the encoder and needs no additional software.

## Install

1. Extract `X-GIF-Saver.zip` to a folder you plan to keep. If you have the source code, use the `extension` folder directly.
2. Open `chrome://extensions/` in Chrome or `edge://extensions/` in Edge.
3. Turn on **Developer mode**, click **Load unpacked**, and choose the folder containing `manifest.json`.
4. Refresh any X tabs that were already open.

To update an unpacked installation, replace the files in the same folder, click **Reload** on the extension card, then refresh X.

## Save a GIF

Click **Save GIF** in the top right corner of a GIF. The button shows progress and changes to **Saved** when the download finishes. Look in your browser’s Downloads list for the file.

- To choose from several GIFs, click the extension icon and select a thumbnail’s **Save GIF** button. The panel lists GIFs currently loaded on the page.
- You can queue up to eight downloads. They run one at a time and continue after you close the panel.
- Filenames include the account name and post ID when available, followed by the media ID, as in `X_alice_123_abC-_1.gif`.
- The interface starts in English on every browser. Select **简体中文** from the language menu in the panel to switch to Simplified Chinese. Your preference is saved on this device.

## Choose a file size

| GIF quality | Maximum long edge | Maximum frame rate |
| --- | ---: | ---: |
| High quality (default) | 720 px | 20 fps |
| Smaller file | 420 px | 12 fps |

The extension converts MP4 animations from X to looping GIFs. It preserves the aspect ratio, avoids upscaling, and may sample fewer frames for longer clips to keep the full duration. GIFs support up to 256 colors per frame, so colors can change slightly. Existing GIF files are saved directly.

## Troubleshooting

- **No button?** Allow the extension to run on X, refresh the page, and open the post or play the GIF. Regular videos, still images, and players without a recognizable media link or thumbnail are skipped.
- **GIF unavailable?** Refresh the post and try again. X may restrict access or remove the media.
- **Large output?** Choose **Smaller file** before saving again. Source files must be at most 32 MiB. Videos longer than two minutes cannot be converted.

## Permissions and privacy

The extension adds buttons on the main, www, and mobile sites for X and Twitter. It retrieves media and previews from `video.twimg.com` and `pbs.twimg.com`. It does not upload media to a conversion service or collect login details or browsing history.

| Permission | Purpose |
| --- | --- |
| [downloads](https://developer.chrome.com/docs/extensions/reference/api/downloads) | Save files and verify that each download finishes. |
| [offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen) | Convert media in a hidden extension page that closes after download. |
| storage | Remember the selected language and quality on this device. |

## Development

The unpacked extension lives in `extension/` and uses [gifenc 1.0.3](https://github.com/mattdesl/gifenc) under the [MIT license](extension/vendor/gifenc-LICENSE.md).

Tests use Node.js 22. Browser tests also need Chrome or Edge and the `ffmpeg`, `ffprobe`, and `openssl` executables on your PATH. They run with a temporary browser profile, a simulated X page, and locally generated media.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:browser
$env:CHANNEL = "msedge"
npm.cmd run test:browser
```

The tests check the English default, live language changes, saved preferences, dynamic posts, downloads, error messages, both quality settings, and GIF playback metadata.
