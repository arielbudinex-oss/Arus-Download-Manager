# Arus Capture store submission

The in-app one click install only works with a store-hosted listing. Chrome and
Edge refuse silent installs from outside their stores on regular Windows PCs,
so the app writes a user policy entry that points the browser at the store item.

Flow after publication:

1. User opens Settings > Capture (or the first run dialog) and clicks Install.
2. Arus writes `HKCU\Software\Policies\<vendor>\<browser>\ExtensionInstallForcelist`.
3. The browser installs Arus Capture on its next start. Remove in Arus deletes the entry.

The browser labels this as installed by your organization. Nothing is hidden:
the same card offers Remove, and the entry can be deleted manually in
`regedit` under the paths above.

## 1. Package the extension

From the repo root in PowerShell:

```powershell
Compress-Archive -Path 'extension\*' -DestinationPath 'dist\arus-capture-1.4.1.zip' -Force
```

Upload the ZIP, not the folder.

## 2. Chrome Web Store

1. Register at https://chrome.google.com/webstore/devconsole (one time, 5 USD).
2. Create a new item and upload the ZIP.
3. Store listing:
   - Name: `Arus Capture`
   - Short description: `Send video, audio, HLS, and links to the Arus download manager, and take over browser downloads.`
   - Detailed description: describe capture, takeover, and the local loopback app. Say that the extension only talks to Arus on this PC.
   - Category: Productivity. Language: English.
   - Privacy policy URL: `https://github.com/arielbudinex-oss/Arus-Download-Manager/blob/main/PRIVACY.md`
4. Privacy practices answers:
   - Single purpose: hand downloads and media links to the local Arus app.
   - Data use: the extension handles URLs, request headers, and cookies only to pass a chosen download to the local app. No data leaves the device.
   - Remote code: none.
5. Permission justification:
   - `webRequest`: detect media and download responses so the app can rebuild the request.
   - `downloads`: pause and cancel a browser download after Arus accepts it.
   - `cookies`: attach the same cookies the browser would send, only for that download.
   - `scripting` and `activeTab`: read media metadata on the page you click.
   - `tabs`: know the current page as Referer and show the per site overlay.
   - `contextMenus`: right click menus for links and media.
   - `storage`: remember overlay and takeover preferences on this PC.
   - `<all_urls>` host permission: downloads can start on any site; capture has to see them to offer Arus. Nothing is read outside the active download or click.
6. Submit for review.

## 3. Edge Add-ons

1. Register at https://partner.microsoft.com/dashboard/microsoftedge (free).
2. Create a new extension and upload the same ZIP.
3. Edge can import the listing from the Chrome Web Store URL once it is live; otherwise fill the same fields and use the same privacy policy URL.
4. Submit for review.

## 4. Activate one click install in the app

After approval, copy both item IDs into `rust-native/src/browser_ext.rs`:

```rust
BrowserDef { id: "chrome", ..., store_id: "<chrome item id>" },
BrowserDef { id: "edge", ..., store_id: "<edge product id>" },
```

Both IDs are 32 characters in the range a to p. Then rebuild and release Arus.
The Install card stays hidden until at least one ID is filled, so the current
manual Load unpacked flow keeps working in the meantime.

For local testing without a listing, set `ARUS_CHROME_EXT_ID` or
`ARUS_EDGE_EXT_ID` before starting the engine and the card appears.

## Notes

- Protected streams such as YouTube video are not supported by design. The extension skips them and tells the user why.
- Extension updates ship through the store channel; `ExtensionSettings` can override the update URL later if a self-hosted feed is ever needed.
- Removing the policy entry does not delete data on disk. It only stops the browser from keeping the extension installed.
