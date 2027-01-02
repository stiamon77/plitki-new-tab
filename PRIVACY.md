# Privacy policy — Plitki

Last updated: January 2, 2027

Plitki has no server, no accounts, no analytics and no ads. The developer receives no data from the extension, except a report you choose to write and submit yourself.

## What is stored, and where

- **In your browser:** tiles (addresses, names, groups), tile images including page screenshots you make, settings, a small stock of wallpapers, and your Unsplash, Finnhub and Sparcero keys if you enter them.
- **In a folder you choose, if you turn on sync:** tiles, groups, settings and images. Keys are not written there. If your cloud app uploads that folder, its provider's privacy policy applies.

A screenshot shows what was on the page when it was taken, including content visible only to you. You can delete or replace it at any time.

## What is sent over the network

Requests go straight from your browser to the services below. They see your IP address, as with any website.

| When | Where | What is sent |
|---|---|---|
| Logo lookup. In the Chrome Web Store version it starts only after you agree | Wikidata, Wikimedia Commons, jsDelivr | The name of the site (for example `example.com`) and the tile name (when you add a site from the toolbar icon, it starts as the page title) |
| Same, full build from GitHub only, after you allow it | Google site icons (`t1.gstatic.com`) | The name of the site |
| You click “From the site”, or add an image by its address | That site | An ordinary page or image request |
| You import from Speed Dial [FVD] with “Download previews” ticked | The sites where those previews are stored | An ordinary image request, without cookies |
| You add a weather tile | geocoding-api.open-meteo.com, api.open-meteo.com | The city name you type, then its coordinates, about every 30 minutes while a new tab is open. Plitki never detects your location |
| The same weather tile, unless you switch “Geomagnetic storms” off in it | services.swpc.noaa.gov | A request for the planet-wide Kp index, about once an hour. Nothing about you or your city |
| You add an exchange-rates tile | www.cbr-xml-daily.ru (rates against the ruble), cdn.jsdelivr.net (everything else) | A request for the daily rates file, about every 2 hours while a new tab is open. For jsDelivr the file name holds the base currency |
| You add a US stocks tile | finnhub.io | What you type in the search, the tickers you picked and your own Finnhub key, about every 5 minutes while a new tab is open |
| You add a European stocks tile, after you allow access | mifid.sparcero.com, mapper.sparcero.com | What you type in the search, the stocks you picked and your own Sparcero key, about every 15 minutes while a new tab is open |
| You add a Russian stocks tile | iss.moex.com | What you type in the search and the tickers you picked, about every 5 minutes while a new tab is open |
| You turn on web wallpapers from Wallhaven | `wallhaven.cc` | The topics you picked |
| You turn on web wallpapers from Unsplash | `unsplash.com` | The topics you picked, your own Unsplash key, and a notice that a photo was used (required by Unsplash) |
| Full build from GitHub only, unless you switch “Tell me about new versions” off | api.github.com | A request for the latest version number, once a day at most, and not on the first day. Nothing about you or your tiles |
| You click “Report” in the settings | GitHub, or the Chrome Web Store support page, opens in a new tab | The text you wrote and, if you leave the box ticked, the Plitki and browser versions, system, language, theme, number of tiles and window size. All of it is shown to you first. Tile addresses and keys are not included. Nothing is published until you submit it there, and GitHub reports are public |
| You click “Search for image” | Google Search opens in a new tab | The tile name and the word “logo” |

IP addresses and local names (`localhost`, `.local`, `.lan`, `.home`, `.internal`) are never looked up in catalogs.

## Use of data

Data is used only to show your new tab page: tiles, their images and wallpapers. It is not sold, not used for advertising or credit decisions, and not read by people. The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Deleting data

Removing the extension deletes everything it stored in the browser. The sync folder is yours: delete it yourself if you no longer need it.

## Contact

Questions: https://github.com/stiamon77/plitki-new-tab/issues

---

# Политика конфиденциальности — Plitki

У Plitki нет сервера, аккаунтов, аналитики и рекламы. Разработчик не получает от расширения никаких данных, кроме сообщения, которое ты сам напишешь и отправишь.

**Где лежат данные.** В браузере: плитки, картинки, в том числе снимки страниц, настройки, запас фонов и ключи Unsplash, Finnhub и Sparcero, если ты их ввёл. В выбранной тобой папке, если включена синхронизация: плитки, группы, настройки и картинки, но не ключи. На снимок попадает всё, что было видно на странице.

**Что уходит в сеть.** Запросы идут из браузера напрямую, сервисы видят IP-адрес:

- поиск логотипа: имя сайта и название плитки — в Wikidata, Wikimedia Commons и jsDelivr (в версии из магазина только после согласия); в полной сборке с GitHub ещё имя сайта — в Google, если разрешить;
- «На самом сайте» и картинка по адресу: обычный запрос к этому сайту;
- перенос из Speed Dial [FVD] с галочкой «Скачать превью»: обычный запрос картинки к сайтам, где она лежит, без cookie;
- плитка погоды: на Open-Meteo.com уходят название города, которое ты впишешь, и его координаты, примерно раз в полчаса, пока открыта новая вкладка. Твоё местоположение Plitki не определяет;
- та же плитка, если в ней не выключены «Магнитные бури»: запрос общего для планеты индекса Kp к services.swpc.noaa.gov, примерно раз в час, без города;
- плитка курсов: запрос дневного файла с курсами к www.cbr-xml-daily.ru (к рублю) или cdn.jsdelivr.net (остальные; в адресе видна основная валюта), примерно раз в 2 часа, пока открыта новая вкладка;
- плитка акций: текст поиска и выбранные бумаги. США — в finnhub.io вместе с твоим ключом, примерно раз в 5 минут; Европа — в sparcero.com вместе с твоим ключом, раз в 15 минут и только после разрешения; Россия — в iss.moex.com без ключа, раз в 5 минут. Всё это, пока открыта новая вкладка;
- фоны из интернета: выбранные темы — в Wallhaven или Unsplash, для Unsplash ещё твой ключ и отметка об использовании фото;
- только полная сборка с GitHub, если не выключено «Узнавать о новых версиях»: запрос номера последней версии к api.github.com, не чаще раза в день и не в первый день. О тебе и плитках там ничего нет;
- «Сообщить» в настройках: в новой вкладке открывается GitHub или страница поддержки в магазине Chrome с твоим текстом и, если не снять галочку, со сведениями: версии Plitki и браузера, система, язык, тема, число плиток и размер окна. Всё это видно заранее, адресов плиток и ключей там нет. Пока ты не отправишь сообщение там, оно не опубликовано; обращения на GitHub видны всем;
- «Искать картинку»: открывается поиск Google с названием плитки.

Данные нужны только для показа новой вкладки, не продаются и не используются для рекламы. После удаления расширения всё, что хранилось в браузере, стирается; папка синхронизации остаётся у тебя.
