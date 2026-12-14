# AdapTDEE

Version 1.0.6 · Offline-first PWA.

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

- **Estimated TDEE:** most recent estimate from the preferred method, in kcal/day. A manual or formula starting value is not yet a data-derived measurement.
- **Reliability:** heuristic assessment of recent data coverage and history. Preliminary estimates are available early but can be very uncertain.
- **Latest weight:** last recorded scale weight, in kg.
- **Trend weight:** underlying tissue-weight estimate from the fixed-density adaptive filter, regardless of the preferred TDEE method. Before data-only initialization, the available seven-day mean is used instead.
- **Average intake · 7D:** mean of logged intake within the last seven calendar days. Fasts count as zero, ranges use their midpoint and missing days are excluded.
- **Trend change · 7D:** current trend weight minus the trend exactly seven calendar days earlier; unavailable until both values exist. Negative means loss, positive means gain.
- **Daily log:** choose a date, record morning weight and total calories consumed that day independently, and save. Return later to complete or correct the entry.
- **Weight trend · 30D:** last 30 calendar days, using the weight graph legend below.

Calorie status:

- **Logged calories:** recorded total, with allowance for ordinary logging error in the model.
- **Fasting:** explicitly recorded zero kcal, not a missing entry.
- **Estimated calories:** approximate total; the filter assigns greater uncertainty than for ordinary logged intake.
- **Estimated range:** minimum and maximum plausible intake; midpoint is used with standard deviation equal to range width divided by √12.
- **Not logged:** no calorie observation. Missing intake is never recorded as zero; the initialized adaptive filter may internally substitute recent intake with large uncertainty. Missing weights are left blank and the initialized filter predicts between weigh-ins.

Expand Additional measurements for enabled fields: steps (count), waist (cm), body fat (%), protein, carbohydrates and fat (g), and notes. A dietary phase marker continues until another marker, including Unspecified; it does not reset the model or require constant calorie intake.

### History

The calendar shows weight (kg) and intake (kcal) on recorded dates. Shaded cells have entries; the accent border marks today. Use the arrows to change month, or tap a day to add or edit it. The daily entry list shows date, phase marker (if present), measured weight, calories or range, and intake status. Edit opens the record; Delete removes it after confirmation. A missing value is shown as a dash or blank. Load more reveals older entries.

### Estimator

- **Preferred estimate:** current result for the selected method, also used on Home and in Statistics. Adaptive is the default.
- **Model interval (approx. 95%):** estimate ± 1.96 model standard deviations where available. This is conditional on model assumptions, not a validated real-world confidence interval. A very wide interval is expected early on and may include implausible values.
- **Reliability:** Preliminary for short histories, Developing for longer but incomplete histories, Good for sufficient recent coverage, and Limited when coverage is particularly sparse. The labels are heuristic, not a guarantee of accuracy.
- **Weight logs / Calorie logs:** recorded days out of the last 28 available calendar days (or fewer if tracking started recently). Estimated and fasting entries count as calorie logs.
- **Compare estimates:** all six methods, with approximate interval half-width (±) when available. A dash means insufficient data. The composition method displays the density source and effective kcal/kg; see Estimation methods below.
- **Estimator history:** estimated TDEE over the selected period, not measured daily expenditure. Green solid = Adaptive; blue-grey solid = composition aware; gold solid = moving averages; purple solid = first regression (14 days by default); muted teal solid = second regression (28 days); olive-grey solid = third regression (56 days).
- **Interpretation:** assumptions and limitations of the estimates.

**Availability versus reliability:** the app deliberately withholds data-only adaptive TDEE until it has two weigh-ins on different dates with complete intervening calorie logs. For morning weights on Monday and Tuesday, Monday's intake is needed, not Tuesday's. Estimated totals, ranges and explicit fasting count as available intake. There is no fixed seven-day waiting period in v1.0.3. The first estimate is strongly regularized toward average intake to avoid treating short-term water changes as tissue changes; the uncertainty is broad. Two weigh-ins alone cannot determine expenditure. Manual and formula starting estimates are available immediately. At least 28 days of consistent logging is recommended for better reliability, not required for an adaptive result. Conventional estimators still require their full window and sufficient coverage.

### Statistics

Use 7D, 14D, 30D, 90D, 180D, 1Y, All or Custom to filter the displayed dates. Custom accepts a start and end date. The filter does not reset the model; estimates can use earlier observations. Period summaries cover available history within the requested dates.

- **Average logged intake:** mean of available calorie entries, including fasts and estimated midpoints, excluding missing days.
- **Average TDEE:** mean of available daily estimates from the preferred method.
- **Trend weight change:** last minus first available trend weight in the period.
- **Weekly rate:** trend change divided by elapsed days and multiplied by seven (kg/week).
- **Cumulative logged energy balance:** sum of daily intake minus estimated TDEE only on days with both values. Negative = estimated deficit; positive = surplus. This is not the full-period energy balance if some days are missing; the number of included days is displayed.
- **Calorie coverage:** days with recorded intake divided by available calendar days in the selected period.
- **Dietary phases:** calendar-day count per phase and average available intake and TDEE within each phase, excluding unavailable observations.

Graphs:

| Plot                        | Series and meaning                                                                                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weight (also Home)          | Green solid: adaptive trend weight (seven-day mean before initialization). Blue-grey dots: actual scale weight. Gold dashed: arithmetic mean of available weigh-ins in the last seven calendar days. |
| Energy intake & expenditure | Green solid: preferred TDEE estimate. Blue-grey dots: recorded daily intake (range midpoint where applicable). Gold solid: seven-day mean of available calorie entries.                              |
| Weight fluctuations         | Green dots: measured scale weight minus trend weight, in kg; positive above trend, negative below.                                                                                                   |
| Optional measurements       | Green dots: actual logged values, in the units of the measurement. Notes are not plotted.                                                                                                            |
| Estimator history           | Six solid lines as described in Estimator.                                                                                                                                                           |
| Weight projection           | Green solid: projected weight with weight-dependent expenditure. Blue-grey dashed: projected weight with constant expenditure.                                                                       |

On Home and Statistics, tap any of the three weight graph legend buttons (or the energy intake & expenditure legend buttons in Statistics) to show or hide its series. Highlighted buttons indicate visible series; dimmed buttons indicate hidden series. All three are enabled initially. At least one remains selected. Each graph retains its own selection while navigating or changing date ranges during the current app session; reopening the app resets them. This is purely a display preference and does not change any calculations or records.

Dietary phase backgrounds are distinct from the plotted series: rose = Cutting, neutral grey = Maintenance, turquoise = Bulking; no shading = Unspecified. The background legend is separate from the data legend. Green series follow the theme accent in light/dark mode. Missing raw measurements are not plotted as zero. Trend lines may contain predictions, not observations. Hover over data dots where supported to see date and value.

#### Planning tools

Open the projection and calorie target calculator. Starting trend weight and TDEE default to current estimates where available and can be overridden. Scenario intake is the assumed constant daily kcal intake; projection horizon is the number of future days. Desired weekly change is negative for loss, positive for gain, zero for maintenance.

- **Projected weight:** conditional final weight with expenditure changing by the configured weight-dependence coefficient per kg of weight change.
- **Constant TDEE:** final weight under the simpler assumption of unchanged expenditure.
- **Projected TDEE:** expenditure at the final projected weight under the weight-dependent model.
- **Calculated intake:** starting TDEE plus effective energy density × desired weekly change / 7. Uses the selected method's density when available, otherwise the fixed density. This is a separate calculation from the scenario intake.

These are mathematical scenarios, not automatic dietary prescriptions or guaranteed forecasts. Long-term changes in activity, body composition and metabolism can invalidate the assumptions.

### Settings

#### Initial estimate

- **Data only (default):** no personal profile or externally supplied TDEE required. Waits for two weigh-ins with complete intervening intake; the first estimate uses that interval with conservative regularization, then adapts as logs accumulate.
- **Manual:** enter a starting maintenance estimate in kcal/day. It is available immediately and progressively corrected by observations.
- **Mifflin–St Jeor:** uses age, height (cm), starting weight (kg), sex used by the equation and activity multiplier to estimate resting energy expenditure and multiply it by activity. Sedentary (1.2) is the default; Light (1.4), Moderate (1.6), High (1.8) and Very high (2.0) are alternatives. Personal fields start blank. This is a theoretical prior, not measured expenditure.

The initial estimate affects the two adaptive methods, not the conventional moving-average or regression methods. Saving changes recalculates the entire history.

#### Daily measurements

Enable the optional fields you want in the logging form. Disabling a field does not delete its existing records. Weight, calories and phase markers remain available.

#### Estimator & advanced settings

| Parameter                    | Default              | Meaning                                                                                                                                                          |
| ---------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preferred estimator          | Adaptive             | Primary TDEE result on Home and Statistics.                                                                                                                      |
| Fixed energy density         | 7,700 kcal/kg        | Assumed energy content of tissue-weight change; also composition fallback.                                                                                       |
| Adaptive responsiveness      | 15 kcal/day per √day | Daily random-walk standard deviation for expenditure. Higher values allow faster adjustment but more noise. Phase changes temporarily increase process variance. |
| Regression windows           | 14, 28, 56 days      | Short, medium and long fitting periods; longer windows respond more slowly.                                                                                      |
| Projection weight dependence | 22 kcal/day/kg       | Assumed expenditure change per kg of weight change in planning scenarios. Zero gives constant TDEE.                                                              |

Save applies changes and recalculates historical estimates. Restore defaults resets only these estimator and projection settings after confirmation; logs and unrelated preferences are kept.

#### Other settings

- **Methodology:** equations, modelling assumptions, references and limitations.
- **Appearance:** System follows the device theme; Light and Dark override it.
- **Data and backups:** export or restore JSON, export or merge CSV, configure emergency reminders, request persistent storage or delete all data. Deletion is separate from estimator reset. See Backup and restore below.
- **About:** app version and offline-first information.
- **Privacy & Analytics:** personal records stay local; shared Cloudflare Web Analytics collects aggregate usage statistics without accessing saved records or using tracking cookies.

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

### v1.0.6

- Enlarge chart axis labels and display abbreviated month names (and years across year boundaries).
- Keep the Daily log date field inside its card on narrow screens.
- Add independently selectable energy intake and expenditure series.

### v1.0.5

- Increase graph point opacity and reduce dietary phase background opacity.

### v1.0.4

- Add independently selectable weight graph series on Home and Statistics.

### v1.0.3

- Initialize data-only adaptive estimates from the first completely logged weigh-in interval, without a seven-day minimum.
- Explain availability, reliability and early uncertainty in the interface.
- Rename cumulative logged energy balance and show included days.
- Use distinct dietary phase backgrounds and separate legends.
- Expand the README into a section-by-section user guide.

### v1.0.2

- Enable shared Cloudflare Web Analytics for the GitHub Pages hostname.

### v1.0.1

- Align Settings, appearance and backup controls with UltraGYM.
- Add estimator defaults reset, blank initial-estimate fields and sedentary activity default.
- Remove redundant homepage estimator button and add the hosted app link.
- Prepare optional Cloudflare Web Analytics integration.

### v1.0.0

- Initial release with daily logging, adaptive and conventional estimators, experimental composition estimation, calendar, statistics, planning tools, offline storage and backup support.
