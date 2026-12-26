# Fix This Page

A browser extension that repairs pages you cannot read or cannot use without a mouse: pale text, buttons with no name, fields with no label, controls the keyboard never reaches.

![The same shop page before and after](docs/before-after.png)

Nothing leaves your browser. There is no account, no server and no AI model.

## Try it

```powershell
git clone https://github.com/cxnieto/fix-this-page
```

Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, choose **Load unpacked** and pick the `extension` folder. Then press `Alt+Shift+F` on any page.

The popup says what it repaired and offers four things:

- **Always on this site** asks for permission for that one site and repairs it on every visit, including content that loads later.
- **Undo** puts the page back exactly as it was.
- **Copy report** gives you a list to send to whoever runs the site: which element, what was wrong, what fixes it.
- **Save names** appears when a control has no name and there is nothing to guess from. You type one.

## Fixes that people share

Colors can be calculated. The name of a mystery icon cannot, so one person has to look at it. **Copy to share** turns the names you typed into an entry for [`extension/fixes.json`](extension/fixes.json). Send it as a pull request, someone reviews it, and everybody who opens that site gets it.

Two rules keep that safe:

- A shared fix can only set `aria-label`, `alt`, `title` or `lang`, as text. It cannot add scripts, links or styles.
- The extension downloads the whole list once a day and looks up the site on your computer, so nobody learns which pages you visit.

The list is empty today.

## How it decides

| Problem | Repair |
| --- | --- |
| Text below the WCAG AA contrast | The nearest color to the original that passes, found by moving it toward black or white |
| Button or link with no name | Icon class, SVG reference, address or id, in that order. If none says anything, it asks you |
| Field with no label | The visible text beside or above it |
| `div` with a click handler | Focus, a button role, and Enter and Space |
| No visible focus | A ring that shows on light and dark backgrounds |

If the background is an image it leaves the text alone, because the contrast cannot be known from the styles.

## Does it work?

`npm run eval` counts errors with [axe-core](https://github.com/dequelabs/axe-core), a separate tool, before and after the repair.

| Pages | Errors of the kinds it repairs | After | Pages left with none |
| --- | --- | --- | --- |
| 18 pages of 5 templates I looked at while building | 516 | 30 | 14 of 18 |
| 20 pages of 10 templates I did not tune for | 124 | 2 | 18 of 20 |
| GOV.UK's page of deliberate errors | 21 | 2 | |

Undo brought back the original error count on all 39 pages. The slowest repair took 46 ms.

Read these numbers with care:

- axe-core sees that a button has a name, not that the name is right. A wrong guess counts as repaired.
- The templates are public Bootstrap themes. Fourteen of the fifteen come from the same author, so they resemble each other, and real sites are messier.
- It does not touch structure: heading order, lists, table headers. On GOV.UK's page, counting the other rules too (except headings and landmarks), 33 errors became 14.

## Known limits

- Guessed names are in English, whatever language the page is in.
- Click handlers added with `addEventListener` are found by their pointer cursor. Without one they are missed.
- It does not look inside frames or closed shadow roots.
- It has not been tested with a screen reader. It is not a substitute for a site that works.

## Tests

```powershell
npm install
npx playwright install chromium
npm test
npm run eval
```

The last test installs the extension in a real browser and uses its popup. The browser's permission to touch the tab is simulated there, because it needs a real click on the toolbar.

## License

MIT
