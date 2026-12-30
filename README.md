# Game site

A website for your games, hosted free on GitHub Pages. You add folders, and GitHub updates the site. You never edit code.

## Add a game

1. Copy `templates/new-game` into `games`, and rename the copy, for example `games/space-race`. This name is used in the game's link.
2. Open `game.txt` and fill in the name, tagline, colour, score and description.
3. Put pictures in `images`. `1.png` comes first and is the cover. To show another picture in the game list, put a `cover.png` next to `game.txt`.
4. In `versions/1.0.0`, put the web game in `web`, put the `.exe` next to `changelog.txt`, and fill in `changelog.txt`.
5. Upload to GitHub.

```
games/
  space-race/
    game.txt
    images/
      1.png
      2.png
    versions/
      1.0.0/
        changelog.txt
        SpaceRace.exe
        web/
          index.html  (and the rest of the web game)
```

A version can have only a web game, only an `.exe`, or both.

## Release an update

1. Copy `templates/new-version` into the game's `versions` folder, and rename the copy to the new number, for example `1.1.0`.
2. Add the new web game and `.exe`, and fill in `changelog.txt`.
3. Upload to GitHub.

The highest number becomes the current version. Older versions stay available until you delete their folder.

## Choose the best games

`Score:` in `game.txt` is a whole number that you choose. Higher means better. The list goes from the highest score to the lowest, and the top three appear under "Best games". A game with a score of 0 never appears there.

## Put the site online (once)

1. Create a **public** repository on GitHub.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Upload this whole folder to the `main` branch. [GitHub Desktop](https://desktop.github.com) is the easiest way, because uploading on the GitHub website is limited to 25 MB per file. Make sure the `.github` folder is included: it publishes the site.
4. After a minute or two the site is at `https://YOUR-NAME.github.io/YOUR-REPO/`.

After that, every upload updates the site. If something looks wrong, open the **Actions** tab: warnings there name the folder to check.

## See it before uploading

Double-click `Preview.bat`, not `index.html`: some previews and browsers block games opened straight from a file. It needs [Node.js](https://nodejs.org). Refresh the page after changing files. The window lists anything that looks wrong.

## Good to know

- **Site name and the line under it:** change them in `site.txt`.
- **Dates** are written year-month-day, like `2027-01-31`.
- **An `.exe` over 100 MB** can't go in the folder. In your repository, open **Releases**, create a release, attach the `.exe`, and paste its link after `Download:` in `changelog.txt`.
- **If the `.exe` needs other files next to it,** as Unity games do, put them all in one `.zip` and use that instead.
- **The whole site can be up to 1 GB.** Delete old versions or use Releases if you get close.
- **Unity web games:** in Player Settings > Publishing Settings, set Compression Format to Disabled, or turn on Decompression Fallback.
- **Godot 4 web games:** turn off Thread Support in the Web export settings.
- **`games.js` is made automatically.** Don't edit it.
