---
name: Daily News
source: "Classic broadsheet newspapers: blackletter nameplate, serif headlines and body text, hairline column rules."
mode: light-only (newsprint on screen, black on white in print)
colors:
  paper: "hsl(42, 38%, 95%)" # page background on screen (newsprint)
  paper-raised: "hsl(42, 30%, 92%)" # boxes, popovers, the "On this day" box
  paper-sunken: "hsl(42, 22%, 88%)" # hover wash
  ink: "hsl(0, 0%, 7%)" # body text, headlines, rules
  ink-muted: "hsl(0, 0%, 30%)" # bylines, datelines, captions, sources
  rule: "hsl(0, 0%, 7%)" # column and section rules (same as ink)
  rule-soft: "hsl(40, 10%, 72%)" # input borders, hairlines inside boxes on screen
  accent: "hsl(355, 62%, 32%)" # screen only: section labels, focus marks; never in print
  focus: "hsl(215, 70%, 40%)" # focus ring
  error: "hsl(0, 70%, 38%)"
  print-ink: "#000000"
  print-paper: "#ffffff"
typography:
  nameplate: { family: "UnifrakturMaguntia", weight: 400, size: "clamp(2.75rem, 7vw, 5.5rem)" }
  headline: { family: "Playfair Display", weight: 700, line-height: 1.1 }
  lead-headline: { size: "clamp(2rem, 4vw, 3.25rem)" }
  story-headline: { size: "1.375rem" }
  brief-headline: { size: "1.0625rem" }
  body: { family: "Source Serif 4", size: "1.0625rem", line-height: 1.55, weight: 400 }
  label: { family: "Source Serif 4", size: "0.75rem", weight: 600, transform: "uppercase small-caps", tracking: "0.08em" }
  print-body: { size: "7.75pt", line-height: 1.2 }
  fallback: "Georgia, 'Times New Roman', serif"
layout:
  max-width: "1280px"
  columns: { wide: 4, medium: 2, narrow: 1, print: 4 }
  column-gap: "1.5rem (print 4mm), with a 1px column rule"
  page-print: "A4 portrait, 10mm margins"
rounded:
  none: 0 # everything on the page
  sm: 2px # buttons and inputs only
elevation:
  flat: "none" # the page is paper: no shadows on stories or boxes
  overlay: "0 4px 16px rgb(0 0 0 / 18%)" # menus and dialogs only, screen only
---

# Daily News design system

## Overview

Daily News looks like a printed broadsheet: newsprint paper, black ink, a blackletter nameplate,
serif headlines, justified text in columns and thin rules between them. On screen the paper is a
warm off-white. In print it is pure black on white, so a black-and-white laser printer gives a
clean newspaper page with no grey backgrounds and no wasted toner.

The UI is built with shadcn/ui. Its theme variables are mapped onto the newsprint palette in
[`design/shadcn-theme.css`](design/shadcn-theme.css). After `npx shadcn@latest init`, replace the
generated theme variables in the app's `tailwindCssFile` with that file's contents (or `@import` it).
There are few controls: the newspaper is for reading, not for operating.

The paper is in Hungarian: every label, link, button and notice, with Hungarian dates. Only the
nameplate "Daily News" stays as it is, because it is the paper's name.

## Page anatomy

From top to bottom:

1. **Ears and nameplate.** The nameplate "Daily News" is centred in blackletter. A small "ear" sits
   on each side, for example the motto ("Hírek, amelyekért érdemes felkelni") on the left and
   "Birmensdorfi kiadás" on the right.
2. **Folio line** between a thick and a thin rule (a "double rule"): the date and weekday
   ("2026. december 21., hétfő"), the edition number ("42. szám"), and "Csak jó hírek".
3. **Lead story** across the first columns, with the largest headline, a one-line deck (subheading)
   in italic, and a drop cap on the first paragraph.
4. **Sections** in this order: Birmensdorf, Zürich, Svájc, Európa, Világ, Magyarország, Ukrajna. Each starts
   with a section label in small caps over a rule. Stories in a section flow in columns.
5. **Ezen a napon** ("On this day") is a boxed feature with a 1px border, for the stories from the past. Each one
   starts with its year in bold.
6. **Footer** in small italic: how the edition was made ("Nyilvános forrásokból gyűjtötte és írta egy
   MI-modell. Minden cikk megnevezi a forrásait.") and the generation time ("Készült: …").

Each story is an `<article>` with its headline as a heading, then the body text, then a **Források** (sources)
line in `ink-muted`, small, listing each source's publication name as a link.

## Colors

- The page is `paper`. Boxes and popovers are `paper-raised`. Hover is `paper-sunken`.
- Text, headlines and rules are `ink`. Secondary text (dateline, sources, footer) is `ink-muted`.
- `accent` is used sparingly on screen only: section labels and the active date in the edition
  picker. Never for body text or headlines, and never in print.
- Links are `ink` with an underline, like a printed reference. On hover the underline thickens.
- Never use grey fills to separate content. Use rules and white space, as a newspaper does.

## Typography

The fonts are open-licensed (SIL OFL) and **self-hosted** with the client build (for example from
`@fontsource` packages), so no request goes to a font CDN. Georgia is the fallback.

- **Nameplate:** UnifrakturMaguntia. Only for the nameplate.
- **Headlines:** Playfair Display 700. The weight and size carry the hierarchy. Headlines are
  sentence case, never all caps.
- **Body:** Source Serif 4, justified, with `hyphens: auto` (the page has `lang="hu"`, so the browser hyphenates Hungarian), and a
  `text-wrap: pretty` paragraph style. Paragraphs after the first are indented, with no gap between
  them.
- **Labels** (section labels, folio line, "Források"): Source Serif 4 600 in small caps with letter
  spacing.
- Numbers in the folio line and dates use old-style figures where the font supports them.

## Layout

- On a wide screen, sections use CSS multi-column layout with a 1px `rule` column rule, 4 columns
  wide, 2 on a tablet, 1 on a phone. The lead story spans columns.
- Headlines, sources lines and short stories don't break across columns (`break-inside: avoid`).
- Corners are square. Buttons and inputs get a 2px radius at most.
- No shadows on the page. Only menus and dialogs float, with the `overlay` shadow.

## Print

Printing is a first-class output, done with the browser's print (Ctrl+P), from a print stylesheet
(`@media print`). The printed edition must look like a newspaper page.

- `@page { size: A4 portrait; margin: 10mm; }`. Black (`print-ink`) on white (`print-paper`) only.
  No backgrounds, no `accent`, no greys below 60% darkness, because laser printers render them as
  dithered dots.
- 4 columns with 4mm gaps and hairline column rules. Body 7.75pt, line height 1.2, so a full edition of
  Hungarian stories fits;
  labels stay at 6.5pt at least, so their small caps print cleanly.
- The nameplate, folio line and lead story start page 1. Each later page repeats nothing (no running
  header), like a real paper.
- App chrome (navigation, edition picker, buttons) is hidden. Only the newspaper prints.
- Links print as their text. The sources line prints each source's publication name, with no long
  URLs.
- Headlines are kept with the first lines of their story (`break-after: avoid`), and no story starts
  on the last line of a column.
- Goal: a full edition fits on at most four A4 pages, printed on both sides of two sheets.

## Components

- **Button:** square-ish (2px radius), 1px `ink` border on `paper`, serif label in small caps. The
  primary action is filled `ink` with `paper` text. Destructive maps to `error`.
- **Edition picker:** a link to the previous and next edition next to the folio line, plus a date
  field. Hidden in print.
- **Loading:** one centred line in italic ("Szedik a lapot…") per area, no skeletons.
- **Empty and error states:** written like a newspaper notice in a bordered box, for example
  "A mai szám még a nyomdában van."

## Do's and Don'ts

- Do reference tokens (`bg-background`, `text-muted-foreground`, `border-rule`). Don't hard-code
  colors or Tailwind palette colors.
- Do keep the page light-only. Don't add a dark theme.
- Don't use images in stories unless a later change adds licensed images. The newspaper works on
  typography alone.
- Don't use emoji, badges, pills, cards with shadows or rounded corners. They break the newspaper.
- Don't introduce new colors. `accent` is the only hue, and only on screen.
