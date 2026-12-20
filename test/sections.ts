/** Sections by the names the page shows, mapped to the keys the server stores and sends the model. */
export const sectionKeys = {
  Birmensdorf: "birmensdorf",
  Zurich: "zurich",
  Switzerland: "switzerland",
  Europe: "europe",
  World: "world",
  Hungary: "hungary",
  Ukraine: "ukraine",
  "On this day": "on_this_day",
} as const;

export type Section = keyof typeof sectionKeys;

export type Region = Exclude<Section, "On this day">;

export const regions: Region[] = ["Birmensdorf", "Zurich", "Switzerland", "Europe", "World", "Hungary", "Ukraine"];
