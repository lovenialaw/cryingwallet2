# Crying wallet

A monthly spending tracker for Malaysian bank statements, starring a wallet that cries when you overspend.

![Crying wallet](design/1-crying-wallet.png)

*The numbers in the picture are made up.*

## What it does

- Reads PDF bank statements in the browser and splits cash in and cash out. The statement is not uploaded anywhere.
- Sorts each transaction into a category by receiver name. Anything unclear is marked Unknown, and you can add, rename and remove categories.
- Home shows tears rising towards the monthly spending limit.
- The calendar shows each day as a teardrop that fills with spending.
- Trends compares months, places and subscriptions.
- Plan has category budgets, savings goals and a 24-hour wait list.
- Scholarship tracks how much allowance is left as a sheet of weekly tickets.

It was built and tested with Bank Muamalat statements. Other banks may need changes in `parser.js`.

## The website

`web.html` is the same app laid out for a computer: the wallet is a little pet that talks, and Home shows the whole month at once. It shares its data with `index.html` in the same browser. It takes its pop-ups and scripts from `index.html`, so it has to be served (see below) rather than opened as a file.

## Run it

There is nothing to install or build. Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

To put it online with GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.

An internet connection is needed for the fonts and for the PDF reader (pdf.js, loaded from a CDN).

## Where data is saved

Outside Claude, everything is kept in that browser's storage. It does not sync between devices, and clearing the browser's data deletes it. Inside Claude, the same code saves to the signed-in person's private storage.

After opening it for the first time, use Settings to fill in the names on your statement, such as the scholarship payer, so those payments are recognised.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | The page and its pop-ups |
| `style.css` | The look |
| `app.js` | Every screen and action |
| `web.html`, `web.css`, `web.js` | The website layout |
| `wallet.js` | The wallet character |
| `icons.js` | Category icons |
| `categories.js` | Categories and sorting rules |
| `parser.js` | Reads the text of a bank statement |
| `store.js` | Saving and loading |
| `design/` | The chosen look and three other ideas |
