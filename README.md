# AdapTDEE

Version 1.0.2 · Offline-first PWA.

**AdapTDEE** is a personal energy expenditure tracker that estimates daily energy expenditure (TDEE) from logged calorie intake and changes in bodyweight over time.

Track weight, compare estimation methods, monitor changes in expenditure and explore conditional weight projections without relying solely on activity multipliers.

Free, offline-capable and without accounts, advertisements or subscriptions.

## Installation

**[Open AdapTDEE](https://fedegianne.github.io/adaptdee/)**

AdapTDEE is a Progressive Web App (PWA) that can be installed directly on your device without using an app store.

### iPhone / iPad

1. Open the app link in Safari.
2. Tap the Share button.
3. Select **Add to Home Screen**.
4. Enable **Open as Web App**, if available.
5. Tap **Add**.

### Android

1. Open the app link in Chrome.
2. Tap the three-dot menu.
3. Select **Install app** or **Add to Home screen**.
4. Confirm the installation.

The app can also be used directly from a desktop browser.

## Features

- Independent daily weight and calorie logging.
- Logged calories, fasting, estimated totals, estimated ranges and missing entries.
- Adaptive TDEE estimation and experimental body-composition-aware estimation.
- Seven-day moving average and three configurable regression windows.
- Estimated uncertainty and data reliability indicators.
- Interactive daily history calendar.
- Weight, calorie intake, expenditure and weight fluctuation graphs.
- Optional steps, waist circumference, body fat percentage, macronutrients and notes.
- Cutting, maintenance and bulking phase markers.
- Custom statistics date ranges.
- Conditional weight projections and calorie target calculator.
- Automatic, light and dark appearance modes.
- Offline functionality, local storage, JSON backup and CSV import/export.

## How to use

### Home

Review the preferred TDEE estimate, latest weight, trend weight and recent intake. Record morning weight and the total calories consumed during that calendar day independently. Return to the entry later to complete or correct it.

Use Fasting for an explicit zero-calorie day, not for unlogged intake. Estimated totals and ranges are treated with greater uncertainty. A missing weight is left blank; the adaptive model can still predict trend weight.

Expand Additional measurements to record enabled fields and optionally set a dietary phase. Phase markers apply from their date until the next marker; they do not reset estimation.

### History

Select a date on the calendar to review, edit or delete its entry. Previous records can also be accessed from the daily entry list.

### Estimator

Compare all six methods, select a preferred method and review its history and reliability. The preferred method is also displayed on Home. Adaptive is the default.

Set an initial estimate in Settings if you want an estimate before enough observations are available. Choose a manual estimate, a Mifflin–St Jeor estimate or data only. The initial estimate is a prior, not a measured TDEE.

### Statistics

Select a preset period or enter a custom date range. Review weight trends, intake and expenditure, scale fluctuations, dietary phases and optional measurements. The recorded-day energy balance excludes days without both an intake and an expenditure estimate.

Planning tools provide conditional weight projections with constant or weight-dependent expenditure, and calculate the intake associated with a chosen weekly weight-change rate. These are mathematical scenarios, not automatic dietary prescriptions.

### Settings

Customize appearance, initial estimate, optional measurements, preferred estimator, regression windows, energy density, adaptive responsiveness and backup reminders. Changing model parameters or editing older entries recalculates the history.

## Estimation methods

Energy balance is approximated as TDEE = intake − energy density × tissue-weight change per day. The default fixed energy density is 7,700 kcal/kg. Weight is assumed to be measured in the morning, before that day's intake.

- **Moving averages:** compare consecutive seven-day average weights and align the intake period with their observation centers.
- **Regression:** fit measured weight against calendar time, weighting the intake to correspond to the fitted slope. Default windows: 14, 28 and 56 days. Sparse windows are withheld.
- **Adaptive:** a three-state linear Kalman filter estimates underlying tissue weight, TDEE and transient water weight. It accommodates missing weight observations, models uncertainty in intake, downweights large scale residuals and allows expenditure to drift. Missing intake is imputed internally from recent intake with large uncertainty; the original entry remains missing. Sparse intake suspends TDEE corrections.
- **Body composition aware (experimental):** the same adaptive model uses a Forbes-inspired effective energy density, (9400F + 1800 × 10.4)/(F + 10.4), where F is mean fat mass in paired weight and body-fat measurements over the previous 60 days. If no such measurements remain, the fixed density is used. Waist is recorded independently. This is a simplified partitioning model, not a direct measurement of fat or lean tissue change; it may be unsuitable for athletic recomposition or deliberate muscle gain.

The model interval is an approximate statistical interval under the assumed noise model. Data quality labels are heuristic and not clinically validated. No estimator can correct unknown systematic calorie-reporting bias, and more history does not necessarily mean greater accuracy after a substantial lifestyle change.

References: [Hall, 2007, Forbes's theory revisited](https://doi.org/10.1017/S0007114507691946); [Hall et al., 2011, Quantification of the effect of energy imbalance on bodyweight](<https://doi.org/10.1016/S0140-6736(11)60812-X>).

## Backup and restore

All logs and preferences are stored locally in IndexedDB. Export a JSON backup from Settings to preserve entries and configuration. Restore replaces the current data after confirmation.

CSV export contains daily measurements. CSV import accepts the exported format or a comma-separated file with `date` (YYYY-MM-DD), `weight` (kg) and/or `calories` (kcal). Optional columns: `status`, `low`, `high`, `steps`, `waist`, `bf`, `protein`, `carbs`, `fat`, `phase`, `notes`. Status values: `logged`, `fast`, `estimate`, `range`, `missing`. Blank calorie values are missing, not zero. Import merges matching dates; imported fields override existing ones.

**Emergency backup reminder:** Browser storage may be deleted by the operating system, browser settings or device loss. Keep regular backups outside the app. A service worker update is not a backup.

## Code structure

- `index.html`, `styles.css`: app shell, responsive layout and themes.
- `js/app.js`: navigation, logging, statistics and settings.
- `js/engine.js`: independent energy balance estimators and projections.
- `js/charts.js`: SVG graphs.
- `js/db.js`: queued IndexedDB snapshot storage.
- `backup.js`: shared backup and reminder interface.
- `js/io.js`: data validation, CSV import and export.
- `sw.js`, `manifest.json`, `icons/`: offline support and installation.
- `tests/engine.test.js`: deterministic synthetic-data and data-format checks.

## Planned features

- Activity-dependent TDEE estimation from historical step counts.
- Further calibration of uncertainty and adaptive model parameters against real-world data.
- Improved physiological modelling of body composition and weight change.

## Updates

After the first successful online launch, the app is intended to work offline. Updates are downloaded when an internet connection is available; reopening the app may be necessary to activate a new version. Application updates normally preserve local records. Export a backup before updating.

### v1.0.2

- Enable shared Cloudflare Web Analytics for the GitHub Pages hostname.

### v1.0.1

- Align Settings, appearance and backup controls with UltraGYM.
- Add estimator defaults reset, blank initial-estimate fields and sedentary activity default.
- Remove redundant homepage estimator button and add the hosted app link.
- Prepare optional Cloudflare Web Analytics integration.

### v1.0.0

- Initial release with daily logging, adaptive and conventional estimators, experimental composition estimation, calendar, statistics, planning tools, offline storage and backup support.
