# Arus privacy policy

Arus is a local Windows download manager. Arus Capture is the companion browser extension.

## What the app does

- Runs entirely on this PC and listens only on the loopback address (127.0.0.1).
- Stores downloads, settings, and history in a local data folder.
- Sends no telemetry, has no accounts, and does not route traffic through a cloud service.
- Contacts GitHub only to check for application updates, unless you turn that off.

## What the browser extension reads

- Page, media, and download URLs plus standard request headers such as Referer and User-Agent, so the app can reproduce a download the same way the browser would.
- Site cookies, only for the download you choose to send to Arus and only as part of that request.
- Extension preferences in chrome.storage.local.

All of this data is sent only to Arus on this device at 127.0.0.1. It is never sent to the developer or any third party. The extension does not inject ads, does not track browsing, and does not load remote code.

## What is not collected

No analytics, no usage statistics, no personal identifiers, no browsing history upload, no advertising identifiers.

## Removing data

Settings and history live in the Arus data folder and can be deleted from Settings or by removing that folder. Uninstalling the extension removes its stored preferences.

## Contact

Open an issue at https://github.com/arielbudinex-oss/Arus-Download-Manager/issues.
