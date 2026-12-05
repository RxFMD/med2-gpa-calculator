# RCSI Year 2 GPA Calculator

An unofficial planning tool for RCSI Medicine Year 2 (2026–27). It runs entirely in the browser and is designed to be hosted as a static site on GitHub Pages.

## Use the calculator

- **Enter grades** computes Knowledge, PPID and Clinical Skills GPAs from the grades entered and their assessment weights.
- **Predict GPA** uses a current pillar GPA, the assessments covered by that GPA and the grades selected for upcoming assessments. Knowledge opens with PT2 and CAP1 selected and PT1, GIHEP and CNS Knowledge assessments included in the baseline by default. You can edit that baseline.
- **Overall GPA** is the arithmetic mean of the three pillar GPAs, using the calculator's specified rule. The dashboard separately checks for a minimum GPA of 2.00 in each pillar.
- **Export backup** and **Import backup** transfer entries between browsers and between the original and migrated websites. Grades, forecasts and PPID attendance are stored in the browser. The app does not upload those entries or backups.

The assessment weights come from the RCSI 2026–27 Marks & Standards, Year 2 tables 4.1–4.7. The calculator excludes blank grades and uses the supplied A+ through F scale, with a maximum of 4.5. Official absence and reassessment adjustments are handled separately.

## Source files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure and navigation |
| `styles.css` | Responsive layout, green and ivory glass styling, and system fonts |
| `app.js` | Grade entry, predictions, navigation, dialogs and browser storage |
| `model.js` | Assessment weights, grade scale and GPA calculations |
| `assets/calculator.svg` | Browser tab icon based on the header calculator mark |
| `tests/calculation.test.js` | Calculation, weight and backup migration checks |
| `.nojekyll` | Publishes static files as written |

## Develop and publish

Use `python3 -m http.server 8000` from the repository root, then open `http://localhost:8000/`. Run `npm test` with Node.js 20 or later. No package installation or build is required.

In GitHub, set **Settings → Pages → Source** to **Deploy from a branch**, select **main** and **/(root)**, then save. GitHub Pages publishes updates when changes are pushed to `main`. The project site URL is <https://rxfmd.github.io/med2-gpa-calculator/>.

For future updates, open this repository in ChatGPT or Codex, describe the change, and ask it to test the result and commit to `main`. Review the deployment under **Actions** or **Settings → Pages**. Keep grade backups, private documents, credentials and third-party font files out of the public repository.
