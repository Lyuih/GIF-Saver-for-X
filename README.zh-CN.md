# GIF Saver for X (Twitter) · 拾帧

[English](README.md) · 简体中文 · [MIT 许可证](LICENSE)

在 X（Twitter）帖子里点击「Save GIF」（保存 GIF），即可把动图保存到浏览器的下载目录。支持桌面版 Chrome 和 Microsoft Edge 116 及以上版本。扩展包含运行时所需的全部文件，使用时无需安装 Node.js 或 FFmpeg。

## 安装

1. 使用本项目时直接选择 `extension` 文件夹。使用 `X-GIF-Saver.zip` 时，先解压到一个能长期保留的位置。
2. 在 Chrome 地址栏输入 `chrome://extensions/`，或在 Edge 地址栏输入 `edge://extensions/`。
3. 开启「开发者模式」，点击「加载已解压的扩展程序」，选中含有 `manifest.json` 的文件夹。
4. 刷新已经打开的 X 标签页。安装后请保留这个文件夹。

## 使用

默认界面为英文。点击工具栏的「GIF Saver for X」图标，在右上角的语言菜单里选择「简体中文」，即可切换面板和网页按钮的语言。浏览器会记住这个选择。下文以中文界面为例。

- 点击动图右上角的「保存 GIF」。转换进度会显示在按钮上，下载完成后显示「已保存」。
- 同一页有多张动图时，可以点击浏览器工具栏的「GIF Saver for X」图标，在列表中按缩略图选择。列表只显示当前网页已经加载的动图。
- 可连续提交多张动图，扩展会依次处理，队列最多容纳 8 项。关闭工具栏面板不影响已经提交的任务。
- 文件名包含能识别出的作者、帖子编号和媒体编号，如 `X_alice_123_abC-_1.gif`。同名文件由浏览器自动重命名。

| 画质 | 最长边上限 | 帧率上限 |
| --- | ---: | ---: |
| 清晰（默认） | 720 px | 20 帧/秒 |
| 小体积 | 420 px | 12 帧/秒 |

扩展使用浏览器在本地把 X 提供的 MP4 动图编码为循环 GIF。小图不会放大，较长的动图会适当降低采样帧率，保留完整时长。GIF 每帧最多有 256 种颜色，画面细节可能与网页播放时有差异。识别到原生 GIF 时直接保存原文件。

## 常见问题

- **没有按钮**。确认浏览器允许扩展在当前 X 网站上运行。刷新页面，打开帖子详情或播放一次动图。普通视频、静态图片以及没有公开媒体地址或对应封面的播放器不会出现按钮。
- **读取失败**。媒体已失效、访问受限或媒体服务器不可用时，扩展无法取回文件。可以刷新页面后再试。
- **文件过大**。先在扩展面板中选择「小体积」，然后重新保存。扩展对输入文件设置了 32 MiB 的上限，对需要转码的动图设置了 2 分钟的时长上限。

## 权限和隐私

扩展仅在 X 和 Twitter 的主站、www 及 mobile 页面注入按钮。它从 `video.twimg.com` 和 `pbs.twimg.com` 获取动图及预览，不上传媒体，不收集登录信息或浏览历史。语言和画质偏好保存在浏览器本地。

| 权限 | 用途 |
| --- | --- |
| [downloads](https://developer.chrome.com/docs/extensions/reference/api/downloads) | 保存文件并确认本次下载结果 |
| [offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen) | 在隐藏的扩展页面中解码和编码，下载完成后关闭 |
| storage | 记住选择的画质和语言 |

## 开发和测试

扩展源码位于 `extension/`。GIF 编码器使用 [gifenc 1.0.3](https://github.com/mattdesl/gifenc)，附有 [MIT 许可证](extension/vendor/gifenc-LICENSE.md)。

测试环境需要 Node.js 22、Chrome 或 Edge。浏览器测试还需要 PATH 中的 FFmpeg、FFprobe 和 OpenSSL。测试使用临时浏览器配置、本地模拟页面和合成媒体，无需登录 X。

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:browser
$env:CHANNEL = "msedge"
npm.cmd run test:browser
```

浏览器测试会验证默认语言、切换语言、偏好保存、页面按钮、面板、两种画质、动态加载、重复识别、错误提示、连续保存、原生 GIF 直存，以及导出文件的 GIF 文件头、尺寸、帧数、循环标记和时长。
