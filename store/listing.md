# Chrome Web Store: what to paste

## Store listing

**Category:** Tools. **Language:** English, then add Russian.

**Description (English)**

Plitki turns your new tab into tiles of the sites you use. No ads, no accounts, no tracking.

• Tiles in groups, plus a row of small quick-access tiles
• Info tiles in the same row: weather for any city, exchange rates, stocks
• Logos found in open catalogs or on the site itself, page screenshots, or your own pictures
• Sync through your own folder: Google Drive, Nextcloud, Dropbox or any other
• Wallpapers: a color, your picture, your folder, or photos by topic from Wallhaven and Unsplash
• Import from browser bookmarks, backup to a file
• Dark and light themes, English and Russian

Plitki has no server. Your tiles stay in your browser and in the folder you choose. Logo lookups start only after you agree and send only the site and tile name.

Open source, GPL-3.0: https://github.com/stiamon77/plitki-new-tab

**Описание (русский)**

Plitki превращает новую вкладку в плитки твоих сайтов. Без рекламы, аккаунтов и слежки.

• Плитки по группам и ряд маленьких плиток быстрого доступа
• Информационные плитки в том же ряду: погода в любом городе, курсы валют и акции
• Логотипы из открытых каталогов или с самого сайта, снимки страниц, свои картинки
• Синхронизация через свою папку: Google Диск, Nextcloud, Dropbox или любую другую
• Фоны: цвет, своя картинка, своя папка или фото по темам из Wallhaven и Unsplash
• Загрузка закладок браузера, копия в файл
• Тёмная и светлая темы, русский и английский

Своего сервера у Plitki нет. Плитки лежат в браузере и в выбранной тобой папке. Поиск логотипов начинается только после согласия и отправляет только имя сайта и название плитки.

Открытый код, GPL-3.0: https://github.com/stiamon77/plitki-new-tab

**Graphics:** `store/icon-128x128.png` (store icon), `store/en/*.png`, `store/ru/*.png` (1280×800), `store/promo-440x280.png`

**Homepage:** https://github.com/stiamon77/plitki-new-tab
**Support:** https://github.com/stiamon77/plitki-new-tab/issues

## Privacy practices

**Single purpose**
Replaces the new tab page with tiles of the user's own sites, arranged in groups over a wallpaper, with optional weather, exchange-rate and stock tiles in the top row.

**activeTab**
When the user chooses to add the open page as a tile from the toolbar icon (its right-click menu, or a click if set so in settings), the extension reads that page's icon and logo links and takes one screenshot for the tile image. Nothing happens without that action.

**scripting**
Runs a small packaged function on the page the user is adding, only after the user chooses to add it, to find its logo and the logo's position for cropping.

**contextMenus**
Adds two items to the right-click menu of the extension's own toolbar icon: open the tiles page, or add the open site as a tile. Nothing is added to web page menus.

**unlimitedStorage**
Tile images and a small stock of 2560×1440 wallpapers are stored locally in IndexedDB and can exceed the default quota.

**Host permissions (optional, `*://*/*`)**
Nothing is granted at install. Access is requested at runtime only for specific sites after the user presses a button: “From the site” reads that site's logo and the access is removed right away; importing tiles from another speed dial downloads their previews from the sites that host them, and the access is removed when the import ends; saving a Sparcero key for European stock prices asks for sparcero.com; “Allow wallhaven.cc” loads wallpapers the user turned on. The pattern is broad only because the user may add any site as a tile.

**Remote code:** No. All code is in the package.

**Data usage:** tick *Web history* (names of sites being added are sent to logo catalogs after consent), *Authentication information* (API keys the user enters for Unsplash, Finnhub or Sparcero, stored only in the browser and sent only to that service), *Location* (only the city the user types for a weather tile; it is never detected) and *Website content* (logos and page screenshots saved as tile images). Leave the rest empty. Tick all three certifications.

**Privacy policy:** https://github.com/stiamon77/plitki-new-tab/blob/main/PRIVACY.md

## Test instructions
No account is needed. Open a new tab → “+” → type `wikipedia.org` → Tab → “Look up” → “Add”. To try the toolbar button, open any page, right-click the Plitki icon and choose “Add this site”. A plain click opens the tiles.
