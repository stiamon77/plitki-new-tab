<img src="store/icon-128x128.png" width="96" align="right" alt="">

# Plitki — ad-free new tab for Chrome

[Русский](README.ru.md)

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/bljagpgiggfgigfjpdfdfamkcbodblai)**

Plitki (Russian for “tiles”) replaces Chrome's new tab page with tiles of your sites. No ads, no accounts, no tracking, no server of ours: your data stays in your browser and, if you want, in a folder you choose.

![Plitki](store/en/1-tiles.png)

| | |
|---|---|
| ![Weather, sun, moon and geomagnetic storms](store/en/2-weather.png)<br>Weather, sun, moon and geomagnetic storms | ![Stocks: US, Europe, Moscow Exchange](store/en/3-stocks.png)<br>Stocks: US, Europe, Moscow Exchange |
| ![Wallpapers by topic or from your folder](store/en/4-wallpaper.png)<br>Wallpapers by topic or from your folder | ![Sync through your own folder, light theme](store/en/5-sync.png)<br>Sync through your own folder, light theme |
| ![Tile editor](docs/img/en/edit.png)<br>Tile editor | |

## What it does

- **Tiles and groups.** Drag to reorder, right-click to edit, an extra row of small quick-access tiles.
- **Tile images.** Looks for a logo in open catalogs or on the site itself, takes a screenshot of the page, or uses your own file, address or Ctrl+V.
- **Sync through your own folder.** Point Plitki at a folder inside Google Drive, Nextcloud, Dropbox or any other synced folder. Tiles, images and settings travel with it. Each computer writes only its own file.
- **Info tiles.** Weather for any city in the top row: now and five days ahead, wind, pressure, sunrise and sunset, moon phase, geomagnetic storms (NOAA), from [Open-Meteo](https://open-meteo.com/). Exchange rates: Bank of Russia against the ruble, [currency-api](https://github.com/fawazahmed0/exchange-api) for everything else. No keys for these. Stocks: US ([Finnhub](https://finnhub.io/)), Europe and London ([Sparcero](https://sparcero.com/)) with your own free key, and the Moscow Exchange without one. Several tiles of each kind.
- **Wallpapers.** A color, one image, your own folder, or pictures by topic from Wallhaven (no key) and Unsplash (your own free key). Random or in order.
- **Import and export.** Plitki backup (JSON), browser bookmarks (HTML) and Speed Dial [FVD] with previews: [how to move](docs/fvd.md).
- English and Russian interface, dark and light themes.

## Install

**From the store:** open [Plitki in the Chrome Web Store](https://chromewebstore.google.com/detail/bljagpgiggfgigfjpdfdfamkcbodblai) and click **Add to Chrome**. It updates by itself. If a new version is waiting for its tabs to close, Plitki shows a small window with an “Update” button.

**From GitHub:** the full build, which can take page screenshots by itself. Plitki tells you about a new version, and you update it by hand: unpack the archive over the old folder and restart Chrome.

1. Download `plitki-<version>.zip` from [the latest release](https://github.com/stiamon77/plitki-new-tab/releases/latest), or build it yourself, and unpack it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `plitki` folder.

Chrome 127 or newer.

## Bugs and ideas

Settings → **More** → **Report**: write what happened and Plitki opens a filled-in GitHub issue. Or go straight to [issues](https://github.com/stiamon77/plitki-new-tab/issues).

## Build

Plain JavaScript with no dependencies and no bundler. Node.js 18+ and `zip` are needed only for packaging:

```
node tools/build.mjs
```

| Output | Difference |
|---|---|
| `dist/plitki` | Full build. Can take a screenshot by itself (asks once for access to all sites and holds it only while taking the picture) and can use Google's site icons. |
| `dist/store` | Chrome Web Store build. Neither of those permissions: screenshots are taken when you add an open site from the toolbar icon, and logo lookups start only after you agree. |

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | When you add the open site from the toolbar icon: find the logo on the open page and take its screenshot. Only that page, only then. |
| `contextMenus` | Right-click menu of the toolbar icon: open tiles or add this site. |
| `unlimitedStorage` | Tile images and wallpapers are kept in the browser. |
| Access to sites (optional) | Asked only for the sites needed, when you press a button that needs them. |

See [PRIVACY.md](PRIVACY.md) for every address Plitki can contact.

## License

[GPL-3.0](LICENSE). Copyright © 2027 stiamon77.

Logo name lists come from [gilbarbara/logos](https://github.com/gilbarbara/logos) and [simple-icons](https://github.com/simple-icons/simple-icons), both CC0. Logos themselves belong to their owners and are not part of this repository.

Weather data by [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0. Its free service is for non-commercial use.

European prices: Data by Sparcero. Chrome opens the Moscow Exchange server only if the [Russian Trusted Root CA](https://www.gosuslugi.ru/crt) is installed on the computer.
