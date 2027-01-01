# Moving from Speed Dial [FVD] to Plitki

[По-русски](fvd.ru.md)

Plitki is an independent project. It is not affiliated with the developers of Speed Dial [FVD].

**Keep FVD installed until you have checked the result.** Chrome deletes its previews together with the extension.

## Tiles and groups

1. In FVD open the settings and click **Export**. Select all the text in the window and copy it.
2. Open Plitki and press **Ctrl+V** anywhere on the page. If you saved the text to a file, use **Settings → Backup → Load from file** instead.
3. Plitki shows what it found. Click **Import**.

Previews that are in the export, and those with a web address, come over at this step. For the web ones Chrome asks for access to the sites that host them; Plitki gives it back as soon as the import ends. You can untick that and skip them.

## All previews

FVD keeps most previews inside the browser and does not put them into the export. Another extension cannot read them, so this step is done by hand, once.

1. Open a tab with FVD and press **F12**, then open the **Console** tab.
2. Copy the whole text of [`tools/fvd-previews.js`](../tools/fvd-previews.js) (the copy button is above the code), paste it into the console and press **Enter**. If Chrome refuses to paste, type `allow pasting`, press Enter and paste again.
3. Chrome downloads `fvd-previews.json`.
4. In Plitki click **Settings → Backup → Load from file** and pick this file while the import card is open. Or pick both files at once: the export and `fvd-previews.json`.

Did the import already? Just repeat it with both: there will be no duplicates, tiles without an image will get one.

The script only reads previews and saves them to your computer. It changes nothing in FVD and sends nothing anywhere. In general, paste into the console only code you have read or trust.
