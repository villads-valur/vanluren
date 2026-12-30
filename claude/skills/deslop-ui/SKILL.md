---
name: deslop-ui
description: Audit a codebase's UI for AI slop (extra text, stray font sizes, off-scale spacing, colour without meaning, mixed icons, best-case mock data, motion in the wrong places) against the project's DESIGN.md, and report findings before fixing anything. Use on "deslop the ui", "/deslop-ui", "check the ui for slop", "design audit", or as a periodic sweep after a batch of agent-built features.
argument-hint: "[path | feature | 'since <git ref>'] (default: the whole app)"
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git log:*), Bash(git grep:*)
---

# Deslop UI

UI slop is what an agent adds, or skips, that makes a screen look machine-made: text nobody needs, values that are close enough, colour everywhere. This skill finds it and reports it. It fixes nothing until I approve the findings.

For slop in prose (PRs, docs, Slack) use `deslop` instead.

## Rules of the audit

1. **The project's design rules win.** Read them first, in full: `DESIGN.md` or whatever the project uses instead (a design or style guide in the docs, the token or theme file, `AGENTS.md`/`CLAUDE.md`, lint rules about styling). The checks below are defaults. Where the project says otherwise (a brand glow, a pulsing live dot, a middle dot in metadata, a serif for headings), it is a decision, not slop. Don't report it. "DESIGN.md" below means these rules, wherever they live. If the project has none written down, say so at the top of the report, treat the token or theme file as the scale and palette, and expect more under "Rules to decide"
2. **Report, then stop.** No edits before I approve. Fixes follow the project's normal workflow (worktree, branch, tests)
3. **Realistic findings only.** Every finding names a file and line, the rule it breaks, and the fix. No "consider", no findings about taste the project hasn't written down. Those go under "Rules to decide"
4. **Count before you read.** Run the mechanical checks first and report the numbers. They show where the slop is and keep the audit honest
5. **A check beats a sentence.** When a finding can be caught by matching code, propose a lint rule or test for it as well as the fix

## Scope

From `$ARGUMENTS`:

- A path or feature: audit that
- `since <ref>`: only UI files changed since that ref (`git diff --name-only <ref>`), for a sweep after a batch of features
- Nothing: every screen and component, and the copy files

UI files are components, screens, style and token files, and translation or copy files. Skip tests and generated code.

The checks apply to any UI stack (web, native, any styling approach). Code in the examples is only an example, so look for the same thing in the project's own syntax.

## The slop list

Look for these first. Most checks below remove some of them:

- Eyebrow text above a title
- Pulse icons and glowing text
- Section names that only label what is plainly below them, typically a label over a sheet or dialog's only list ("Options")
- All caps labels with wide letter-spacing
- Sparkle icons
- Separator lines between sections
- A second typeface, serif mixed with sans
- Emojis in UI copy
- Scroll or entrance reveal animations
- Icons from the default set mixed with hand-drawn ones
- Purple, or any colour that isn't in the palette

## Checks

### 1. Delete the text

- A paragraph, heading or caption that restates what the visual next to it already shows (a chart with a sentence explaining the trend)
- Supporting text under a title that adds nothing, helper text on a self-explaining control. A subtitle has to say something the title and the options below it don't ("Choose a plan and a billing period." above a plan picker and a period picker)
- The same thing shown twice on one screen, data as well as copy. Each fact shows once (a "Status" stat next to a status badge, a stat that repeats the page title)
- A stat with no value yet ("Assignee: None"). Leave it out until there is one
- A placeholder that repeats its label (label "First name", placeholder "First name"). A placeholder is an example, or empty
- Symbols standing in for icons or words in copy: arrows, check marks, bullets
- Names that are poetic or vague where a role fits. A token, variant or component is named for what it does ("hover", "button-pressed"), not how it feels ("quiet", "soft", "whisper")

### 2. One typeface, fewer sizes

- Count every font size in use, class-based and inline. Report the list with counts. Anything outside the project's type scale is a finding, and so is a scale with more than about six sizes
- A second font family anywhere
- All caps anywhere, section labels included, whether typed or set in CSS (`uppercase`, `text-transform`). Use sentence case, and drop the wide letter-spacing that came with the caps
- The biggest heading style on a screen with little content
- Hierarchy made only with size and weight where a quieter colour would do
- Changing numbers without tabular figures, large headings without tight tracking

### 3. Spacing and alignment

- Values off the spacing scale, arbitrary values (`p-[18px]`, `marginTop: 13`), one-off heights on controls
- Proximity: a label further from its own field than from the neighbouring one, a caption closer to the next card than to its own, groups with the same gap inside and between
- Nested corners: an inner radius should be the outer radius minus the padding between them. The same radius on both is a finding
- Edges that almost line up

### 4. Colour has to mean something

- List what each accent colour is used for. One colour, one meaning. An accent on something that isn't an action or a state is a finding
- Count accents per screen against the limit in DESIGN.md
- More than one filled primary button on a screen. The other actions use a quieter variant
- Colours outside the palette: raw hex or rgba, palette tokens that DESIGN.md doesn't define
- Neutrals without levels: text faded with ad hoc opacity instead of the next neutral step. The fix is one step down when something shouts, one step up when it's hard to read
- A palette colour with no use anywhere is a finding against DESIGN.md itself

### 5. One icon set

- Every icon source in the project: packages, hand-drawn SVG components, emoji and text glyphs used as icons. More than one set is a finding, apart from the custom icons DESIGN.md allows
- Count icon sizes and stroke widths. Each should come from a short list
- An icon that doesn't show what the thing is. No sparkles (a sparkles icon on an export option)
- An icon larger than the text it sits next to, an icon-only button with a target smaller than the platform's minimum (about 44pt on iOS, 48dp on Android, 24px on web)

### 6. Real data

- Read what the backend allows before judging mocks: schema, validation and limits (name lengths, list sizes, optional fields)
- Seed data, component previews or showcase screens, screenshots and previews that only show the best case: short names, round numbers, full profiles
- Each list and card against the worst case the backend allows: the longest name, one item, the maximum, empty, a tie, a missing avatar. Report what breaks from reading the layout (no truncation, a fixed width, a row that can't wrap)
- Counts that read "1 members", old timestamps as "340 days ago"

### 7. Motion where something changes

- State changes with no transition: content that appears, leaves or changes size abruptly
- Motion where nothing changed: entrance animations on static content, staggered reveals on every list, anything that loops without a reason
- Durations and easings that aren't the project's shared ones
- Animations that ignore the reduced motion setting
- Buttons and other tappable things with no pressed or hover feedback

Only find these. If the project has motion skills installed (`improve-animations`, `remove-animations`, `find-animation-opportunities`, `animate`), name the one to run for the fix instead of proposing values yourself.

## Report

1. **Numbers**: one table of the mechanical counts (font sizes, off-scale values, raw colours, icon sources, sizes and strokes, durations, uppercase styles, sparkle icon imports, placeholders equal to their label)
2. **Findings**: one table, worst first, with columns: where (`file:line`), check, what, fix. Group repeats of the same finding into one row with a count
3. **Rules to decide**: things that look like slop but DESIGN.md is silent on. One line each, as a proposed rule with its reason, for me to accept or drop. Accepted rules go into DESIGN.md, so the next agent doesn't repeat it. If the project has no design rules file, offer to start a `DESIGN.md` from the accepted rules
4. **Checks worth automating**: findings a lint rule or test would catch

Then stop and ask which findings to fix.

## Fixing, after approval

- Smallest change that removes the finding. Deleting beats rewording
- Swap an off-scale value for the nearest one on the scale, a raw colour for its token
- Don't restyle a screen beyond the approved findings
- Run the project's lint and tests, and list what I should look at in the running app
