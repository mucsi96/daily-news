# Spec Delta

## MODIFIED Requirements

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

### Requirement: A full edition fits on two sheets
An edition with a lead story, two stories in each of the seven regions and three "On this day"
stories, written in Hungarian at the lengths the generation allows, SHALL print on at most four A4 pages,
so it fits on both sides of two sheets.

#### Scenario: Full edition page count
- **GIVEN** an edition of that size with Hungarian stories at their maximum length
- **WHEN** it is printed to PDF
- **THEN** the PDF has at most four pages
