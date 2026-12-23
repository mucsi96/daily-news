# edition-printing Specification

## Purpose

Lets the owner print an edition on a black-and-white laser printer so that the paper looks like a
real newspaper page.

## Requirements

### Requirement: An edition can be printed from the page
While an edition is shown, the profile menu SHALL have a "Nyomtatás" item that opens the browser's
print dialog for that edition.

#### Scenario: Print button
- **WHEN** the owner opens an edition, opens the profile menu and clicks "Nyomtatás"
- **THEN** the browser's print dialog opens for the page

### Requirement: Print shows only the newspaper
When printed, the page SHALL show only the newspaper (nameplate, folio line, stories, sources, "Ezen a
napon" and the footer) and SHALL hide the app's controls, such as the edition links, the profile
menu and notices about other editions.

#### Scenario: Controls hidden in print
- **WHEN** an edition is rendered for print
- **THEN** the "Daily News" heading, the stories and their sources are visible
- **AND** the "Előző szám", "Következő szám" and "Profilmenü" controls are not visible

### Requirement: Print is black on white in newspaper columns
The printed page SHALL be A4 portrait, black text and rules on a white background with no background
fills or colors, with the stories set in columns separated by rules. Source links SHALL print as
their publication names, not as addresses, and citations within paragraphs SHALL NOT print, as the
"Sources" line names the same pages.

#### Scenario: Printed colors
- **WHEN** an edition is rendered for print
- **THEN** the page background is white and the text and rules are black

#### Scenario: Sources print as names
- **WHEN** an edition with a source "Limmattaler Zeitung" is printed to PDF
- **THEN** the PDF text contains "Limmattaler Zeitung" and not the source's address

#### Scenario: Inline citations are not printed
- **WHEN** an edition whose paragraph cites "(birmensdorfer.ch)" is printed to PDF
- **THEN** the PDF text contains the paragraph without "birmensdorfer.ch"

### Requirement: A full edition fits on two sheets
An edition with a lead story, two stories in each of the seven regions and three "On this day"
stories, written in Hungarian at the lengths the generation allows, SHALL print on at most four A4 pages,
so it fits on both sides of two sheets.

#### Scenario: Full edition page count
- **GIVEN** an edition of that size with Hungarian stories at their maximum length
- **WHEN** it is printed to PDF
- **THEN** the PDF has at most four pages
