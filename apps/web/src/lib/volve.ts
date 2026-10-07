import { INPUT_NAMES, VOLVE_CASE, type InputKey } from "@poros/engine";
import { DIST_LABELS, enteredText } from "./case-state";
import { signed } from "./number";

export const VOLVE_REFERENCES = {
  directorate: 18.7,
  operatorModel: 21.97,
} as const;

export const VOLVE_RESULT = {
  p90: "12.9",
  p50: "16.3",
  p10: "20.4",
  directorateExceedance: 22,
} as const;

export type VolveSourceId = "directorate" | "licence" | "model" | "discovery" | "map" | "plan" | "sanchez" | "dongmo" | "pelemo" | "agustin";

export const VOLVE_SOURCES: Readonly<Record<VolveSourceId, { label: string; href?: string }>> = {
  directorate: {
    label: "Norwegian Offshore Directorate, Volve field factpage: in-place and recoverable volumes",
    href: "https://factpages.sodir.no/en/field/pageview/all/3420717",
  },
  licence: {
    label: "Equinor, Volve data sharing: the data set and the Equinor Open Data Licence",
    href: "https://www.equinor.com/energy/volve-data-sharing",
  },
  model: {
    label: "Equinor, Volve simulation model output, September 2016 (VOLVE_2016.PRT), as mirrored on GitHub",
    href: "https://github.com/f0nzie/volve_eclipse_reservoir",
  },
  discovery: {
    label:
      "Statoil (1993), discovery evaluation report, well 15/9-19 SR, Theta Vest structure: sections 4.2 and 10.1, tables 6.2 and 10.1. In the Volve data set.",
  },
  map: {
    label:
      "Equinor (2018), Volve field formation map, in the Volve data set, measured from the copy in the University of Aberdeen's Volve field development project brief (2023).",
  },
  plan: {
    label: "Statoil (2004), Volve plan for development and operation (PUD)",
    href: "https://cdn.equinor.com/files/h61q9gi9/global/58132bf33b3abe0defba0f675a682003043f0686.pdf",
  },
  sanchez: {
    label: "Sánchez González, J. A. (2022), static characterisation of the Volve field, thesis, UNAM",
    href: "https://ru.dgb.unam.mx/bitstream/20.500.14330/TES01000832540/3/0832540.pdf",
  },
  dongmo: {
    label: "Dongmo et al. (2022), reserves of well F-12 of the Volve field, Journal of Ecology and Natural Resources 6(4)",
    href: "https://medwinpublishers.com/JENR/comparison-study-between-different-methods-used-in-the-estimation-of-reserves-in-well-f-12-of-volve-field.pdf",
  },
  pelemo: {
    label: "Pelemo-Daniels, D. and Stewart, R. R. (2024), petrophysical property prediction, Volve field, Applied Sciences 14(4)",
    href: "https://www.mdpi.com/2076-3417/14/4/1345",
  },
  agustin: {
    label: "Agustin and Lubis (2025), 4D seismic analysis of the Hugin Formation, Volve field, JGEET",
    href: "https://journal.uir.ac.id/index.php/JGEET/article/view/24368",
  },
};

const BASIS: Readonly<Record<InputKey, string>> = {
  area: "Measured on Equinor's map of the field, inside the 3,120 m oil-water contact of the development plan: 4.5 to 6.0 km², depending on where the southern edge of the trap is drawn. Sánchez González (2022) and Dongmo et al. (2022) give about 6 km².",
  grossThickness:
    "Statoil's 1993 discovery report: 18 m drilled in well 15/9-19 SR, thinned by faults; 24.7 to 27.0 m once the faulting is restored; 35.5 m, the thickest Hugin in nearby wells. Statoil used 18, 27 and 36 m. As a check, the operator's model holds 135.7 million m³ of rock above its contacts, which over 5.2 km² is 26 m.",
  ntg: "Share of model cells at or above the operator's 10% porosity cut-off: 0.926 for the field, 0.916 to 0.956 by region. The 1993 discovery well gave 0.924, and Pelemo-Daniels and Stewart (2024) give 0.9.",
  porosity:
    "Model cells at or above the cut-off average 0.223, from 0.197 to 0.247 by region. The 1993 discovery well gave 0.226, and published averages run from 0.21 to 0.23.",
  sw: "Connate water in the model's net cells averages 0.177, from 0.164 to 0.201 by region. The 1993 discovery well, high on the structure, gave 0.11, and Statoil then used 0.05 to 0.20.",
  boi: "The model's PVT tables at its initial 337 bar give 1.376 for the 15/9-19 A oil and 1.498 for the main-field oil. The field averages 1.45 two ways: from the tables and from pore volume over stock-tank oil. Samples from the 1993 discovery well gave 1.50 and 1.505.",
};

export type VolveRow = { key: InputKey | "correlation"; input: string; entered: string; basis: string };

export function volveRows(): VolveRow[] {
  const keys: InputKey[] = ["area", "grossThickness", "ntg", "porosity", "sw", "boi"];
  const rows: VolveRow[] = keys.map((key) => {
    const input = VOLVE_CASE.inputs[key];
    return { key, input: INPUT_NAMES[key], entered: `${DIST_LABELS[input.dist.type]}: ${enteredText(input)}`, basis: BASIS[key] };
  });
  const pair = VOLVE_CASE.correlations[0];
  rows.push({
    key: "correlation",
    input: "Porosity and water saturation",
    entered: `Rank correlation ${signed(pair.spearman, 2)}`,
    basis: "Measured across the model's 63,370 cells at or above the porosity cut-off.",
  });
  return rows;
}
