# Design system

One signature: the forward lean. The logo, the active page mark, rating strokes and the motion tape share a 12 degree slant. Everything else stays quiet.

- **Tokens** are CSS variables in `src/app.css`: surfaces, lines, three text levels, accent, profit, loss, warning, spacing, radii (4 to 8 px), durations (90 to 220 ms).
- **Themes:** dark, light, like macOS. Accent, profit and loss colours can be changed, including a blue and orange pair.
- **Colour meaning:** profit and loss colours only for results. Chart series use a fixed order of eight checked colours. Neutral counts use the accent.
- **Numbers:** tabular figures, explicit plus and minus.
- **Charts:** one axis, thin marks, tooltips, legend from two series. Long lines are reduced to at most 1,600 points that keep every extreme.
- **Motion:** short fades. Off when macOS reduces motion.
- **Words:** sentence case, plain verbs. Errors say what to do.
- **Keyboard:** visible focus, all shortcuts listed and changeable in Settings.
- **Logo:** `assets/`, with light, dark and single-colour variants.
