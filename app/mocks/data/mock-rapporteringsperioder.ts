import { addDays, addWeeks, differenceInWeeks, format, startOfWeek, subWeeks } from "date-fns";
import { uuidv7 } from "uuidv7";

import {
  AKTIVITET_TYPE,
  ARBEIDSSOKERSTATUS_AARSAK,
  INNSENDT_TIL,
  MELDEKORT_TYPE,
  OPPRETTET_AV,
  RAPPORTERINGSPERIODE_STATUS,
  ROLLE,
} from "~/utils/constants";
import { konverterTilISO8601Varighet } from "~/utils/dato.utils";
import { ScenarioType } from "~/utils/scenario.types";
import type {
  IAktivitet,
  IPerson,
  IRapporteringsperiode,
  ISaksbehandler,
  TRolle,
} from "~/utils/types";

import {
  lagAlternerendeArbeidsUker,
  lagArbeidUker,
  lagDager,
  lagPeriodeDatoFor,
  lagRapporteringsperiode,
} from "../mock.utils";

/**
 * Beregner antall uker fra uke 52 i fjor til i dag
 * Sikrer at vi alltid starter fra årsskiftet (uke 52-01)
 */
function beregnUkerFraAarsskifte(): {
  uke52_01: number;
  uke02_03: number;
  uke04_05: number;
  uke06_07: number;
} {
  const iDag = new Date();
  const innevarendeAar = iDag.getFullYear();

  // Finn første mandag i uke 52 i fjor (rundt 23. desember)
  const forrigeAar = innevarendeAar - 1;
  const uke52Start = new Date(forrigeAar, 11, 23); // 23. desember i fjor
  const forsteMandag52 = startOfWeek(uke52Start, { weekStartsOn: 1 });

  // Beregn uker fra første mandag i uke 52 til i dag
  const ukerFraUke52 = differenceInWeeks(iDag, forsteMandag52);

  return {
    uke52_01: ukerFraUke52, // Uke 52-01 (eldst)
    uke02_03: ukerFraUke52 - 2, // 2 uker senere (en meldekortperiode)
    uke04_05: ukerFraUke52 - 4, // 4 uker senere (to meldekortperioder)
    uke06_07: ukerFraUke52 - 6, // 6 uker senere (tre meldekortperioder)
  };
}

// Typedefinisjon for periodekonfigurasjon
type PeriodeConfig = {
  periode: Partial<IRapporteringsperiode>;
  ukerFraIDag: number;
  meldedatoRelativTilPeriodeSlutt?: number | null;
  innsendtTidspunktRelativTilPeriodeSlutt?: number | null;
  aktiviteter?: Array<null | Pick<IAktivitet, "type" | "timer">[]>;
  rolle?: TRolle;
};

// Beregn uker fra årsskiftet en gang ved oppstart
const UKER_FRA_AARSSKIFTE = beregnUkerFraAarsskifte();

// Scenario data configurations
const SCENARIO_CONFIGS: Record<ScenarioType, PeriodeConfig[]> = {
  [ScenarioType.BEREGNING_FEILET]: [
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: UKER_FRA_AARSSKIFTE.uke06_07, // Uke 06-07 (nyest)
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("3") }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("3") }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
      ],
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: UKER_FRA_AARSSKIFTE.uke04_05, // Uke 04-05
      aktiviteter: lagArbeidUker("5"),
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: UKER_FRA_AARSSKIFTE.uke02_03, // Uke 02-03 (beregning feilet)
      aktiviteter: [
        null, // Mandag
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }], // Torsdag
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }], // Torsdag uke 2
        null,
        null,
        null,
      ],
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: UKER_FRA_AARSSKIFTE.uke52_01, // Uke 52-01 (eldst, fra årsskiftet)
      aktiviteter: [
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("3") }], // Mandag
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }], // Torsdag
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    },
  ],

  [ScenarioType.KORRIGERT_AV_BRUKER]: [
    {
      periode: {
        id: "019a6dec-6b18-7b0b-b884-f9f13fa47660",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 10,
    },
    {
      periode: {
        id: "019a6de1-eecb-7b61-b2f7-cda0ff7cd303",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: false, // Kan ikke endres fordi det finnes en korrigering av denne
      },
      ukerFraIDag: 8,
    },
    {
      periode: {
        id: "019a6de2-3081-7ada-8e8b-f3e96f7e07ff",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        begrunnelse:
          "Feil antall arbeidstimer registrert i systemet. Bruker hadde faktisk jobbet full tid denne perioden, men det ble ved en inkurie registrert som deltid. Dette har ført til feil beregning av dagpenger for perioden og må korrigeres omgående. Bruker har også dokumentert arbeidstiden gjennom timeregistreringssystemet hos arbeidsgiver, og disse dokumentene kan fremlegges ved behov.",
        originalMeldekortId: "019a6de1-eecb-7b61-b2f7-cda0ff7cd303",
        kilde: {
          rolle: ROLLE.Bruker,
          ident: "987654321",
        },
        kanSendes: false,
        kanEndres: true, // Korrigering kan endres
      },
      meldedatoRelativTilPeriodeSlutt: 1,
      innsendtTidspunktRelativTilPeriodeSlutt: 3,
      ukerFraIDag: 8,
      aktiviteter: lagArbeidUker("7.5"), // Korrigert: 7.5 timer/dag
    },
  ],

  [ScenarioType.KORRIGERT_AV_SAKSBEHANDLER]: [
    {
      periode: {
        id: "019a6dec-d7a3-7b41-8c3d-9106fa980ffd",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 10,
    },
    {
      periode: {
        id: "019a6ded-1125-717e-9317-079007ce6902",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: false, // Kan ikke endres fordi det finnes en korrigering av denne
      },
      ukerFraIDag: 8,
    },
    {
      periode: {
        id: "019a6ded-3ccd-7925-a528-66516f71772d",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        begrunnelse: "Feil antall arbeidstimer",
        originalMeldekortId: "019a6ded-1125-717e-9317-079007ce6902",
        kilde: {
          rolle: ROLLE.Saksbehandler,
          ident: "Z123456",
        },
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("2") }],
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("2") }],
        null,
        null,
        null,
      ],
      meldedatoRelativTilPeriodeSlutt: 1,
      innsendtTidspunktRelativTilPeriodeSlutt: 5,
      ukerFraIDag: 8,
    },
  ],

  [ScenarioType.SENDT_FOR_SENT]: [
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 5,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      innsendtTidspunktRelativTilPeriodeSlutt: 9, // 1 dag etter sisteFristForTrekk
      ukerFraIDag: 7,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 9,
    },
  ],

  [ScenarioType.IKKE_SENDT_INN]: [
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.TilUtfylling,
        registrertArbeidssoker: true,
        kanSendes: true,
        kanEndres: false, // Kan ikke endres fordi den ikke er innsendt ennå
      },
      ukerFraIDag: 2,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 4,
      aktiviteter: lagAlternerendeArbeidsUker("2"),
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 6,
      aktiviteter: lagArbeidUker("3"),
    },
  ],

  [ScenarioType.FLERE_BEREGNEDE]: [
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 2,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 4,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 6,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 8,
    },
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 10,
    },
  ],

  [ScenarioType.ARENA_MELDEKORT]: [
    // Meldekort til utfylling opprettet av Arena
    {
      periode: {
        opprettetAv: OPPRETTET_AV.Arena,
        status: RAPPORTERINGSPERIODE_STATUS.TilUtfylling,
        kanSendes: true,
        kanEndres: true,
      },
      ukerFraIDag: 0,
    },
    // Innsendt meldekort opprettet av Arena
    {
      periode: {
        opprettetAv: OPPRETTET_AV.Arena,
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 2,
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
      ],
    },
    // Etterregistrert meldekort opprettet av Arena
    {
      periode: {
        opprettetAv: OPPRETTET_AV.Arena,
        type: MELDEKORT_TYPE.ETTERREGISTRERT,
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 4,
      aktiviteter: [
        null,
        null,
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    },
  ],

  // Brukers meldekort stanset for ca. 3 måneder siden. Ingen perioder etter
  // det——behøves for å teste "opprett meldekort" for perioder som mangler.
  // Hardkodede ID-er for demo-miljø slik at URL-er kan deles: i dev-modus laster Vite på nytt
  // og genererer nye data ved hvert filsave, så uten faste ID-er ville periode-URL-er sluttet
  // å fungere hver gang man lagrer en fil mens man ser på denne brukeren.
  [ScenarioType.STOPPET_FOR_3_MANEDER]: [
    {
      periode: {
        id: "019a6ded-0100-7000-a000-000000000001",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 19,
      aktiviteter: lagArbeidUker("7.5"),
    },
    {
      periode: {
        id: "019a6ded-0100-7000-a000-000000000002",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 17,
      aktiviteter: lagAlternerendeArbeidsUker("4"),
    },
    {
      periode: {
        id: "019a6ded-0100-7000-a000-000000000003",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 15,
    },
    {
      periode: {
        id: "019a6ded-0100-7000-a000-000000000004",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 13,
    },
  ],

  [ScenarioType.FULL_DEMO]: [
    // Arena meldekort innsendt med aktiviteter
    // Hardkodet ID for demo-miljø slik at URL-er kan deles
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000001",
        opprettetAv: OPPRETTET_AV.Arena,
        type: MELDEKORT_TYPE.ETTERREGISTRERT,
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 54,
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: konverterTilISO8601Varighet("7.5") }],
        null,
        null,
      ],
    },
    // Arena meldekort innsendt (etterregistrert)
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000002",
        opprettetAv: OPPRETTET_AV.Arena,
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 52,
      aktiviteter: [
        null,
        null,
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    },
    // 5. Ferdig beregnet, Utdanning onsdag, Jobb tirsdag/torsdag 2h, Syk fredag uke 2
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000003",
        opprettetAv: OPPRETTET_AV.Arena,
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null, // mandag uke 1
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }], // tirsdag uke 1
        null, // onsdag uke 1
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }], // torsdag uke 1
        null, // fredag uke 1
        null,
        null, // helg
        null, // mandag uke 2
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }], // tirsdag uke 2
        null, // onsdag uke 2 (27. nov - SLETTET)
        null, // torsdag uke 2 (28. nov - SLETTET)
        [{ type: AKTIVITET_TYPE.Syk }], // fredag uke 2
        null,
        null, // helg
      ],
      innsendtTidspunktRelativTilPeriodeSlutt: 0,
      ukerFraIDag: 50,
    },
    // 6. Ferdig beregnet, Syk torsdag uke 22, Sendt inn en dag etter fristen
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000004",
        opprettetAv: OPPRETTET_AV.Arena,
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
        null,
      ],
      innsendtTidspunktRelativTilPeriodeSlutt: 5,
      ukerFraIDag: 48,
    },
    // 7. Korrigering Innsendt, Glemt å føre aktiviteter
    {
      periode: {
        id: "019a6ded-91d5-7ee2-948d-eb1cc7766885",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        begrunnelse: "Glemt å føre aktiviteter.",
        originalMeldekortId: "019a6ded-c7ef-788e-9850-e1c7188d6ba6",
        kanSendes: false,
        kanEndres: true,
        sisteFristForTrekk: null,
      },
      aktiviteter: [
        [{ type: AKTIVITET_TYPE.Fravaer }],
        [{ type: AKTIVITET_TYPE.Fravaer }],
        [{ type: AKTIVITET_TYPE.Fravaer }],
        [{ type: AKTIVITET_TYPE.Fravaer }],
        [{ type: AKTIVITET_TYPE.Fravaer }],
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
      meldedatoRelativTilPeriodeSlutt: 1,
      innsendtTidspunktRelativTilPeriodeSlutt: 4,
      rolle: ROLLE.Saksbehandler,
      ukerFraIDag: 46, // samme som under, korrigering
    },
    // 8. Ferdig beregnet
    {
      periode: {
        id: "019a6ded-c7ef-788e-9850-e1c7188d6ba6",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: false,
      },
      ukerFraIDag: 46,
    },
    // 9. Ferdig beregnet, Arbeid 4 timer hver onsdag
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000005",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        null,
        null,
      ],
      ukerFraIDag: 44,
    },
    // 10. Ferdig beregnet, Arbeid 4 timer hver onsdag
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000006",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        null,
        null,
      ],
      ukerFraIDag: 42,
    },
    // 11. Ferdig beregnet, ingen aktiviteter
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000007",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
        begrunnelse: "Bruker var ikke i stand til å sende meldekort",
      },
      aktiviteter: [
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        null,
        null,
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        null,
        null,
      ],
      ukerFraIDag: 40,
      meldedatoRelativTilPeriodeSlutt: 0,
      innsendtTidspunktRelativTilPeriodeSlutt: 10,
      rolle: ROLLE.Saksbehandler,
    },
    // 12. Ferdig beregnet, Utdanning onsdag, Jobb tirsdag/torsdag 2h, Syk fredag uke 2
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000008",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }, { type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Utdanning }],
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
      ],
      ukerFraIDag: 38,
    },
    // 13. Ferdig beregnet, Utdanning onsdag, Jobb tirsdag/torsdag 2h, Syk fredag uke 2
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000009",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
      ],
      ukerFraIDag: 36,
    },
    // 14. Ferdig beregnet,  ingen aktiviteter
    {
      periode: {
        id: "019a6dee-0000-7000-a000-00000000000a",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 34,
    },
    // 15. Ferdig beregnet,  ingen aktiviteter
    {
      periode: {
        id: "019a6dee-0000-7000-a000-00000000000b",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 32,
      innsendtTidspunktRelativTilPeriodeSlutt: 12,
    },
    // 16. Korrigering Innsendt, Glemt å føre aktiviteter, Saksbehandler
    {
      periode: {
        id: "019a6dee-4eb6-703e-a421-b427edcb2cae",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        begrunnelse: "Glemt å føre aktiviteter.",
        originalMeldekortId: "019a6dee-13ba-7996-a2b5-2205d22593d5",
        kilde: { rolle: ROLLE.Saksbehandler, ident: "Z993298" },
        kanSendes: false,
        kanEndres: true,
        sisteFristForTrekk: null,
      },
      aktiviteter: [
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        [{ type: AKTIVITET_TYPE.Syk }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
      ],
      meldedatoRelativTilPeriodeSlutt: 1,
      innsendtTidspunktRelativTilPeriodeSlutt: 3,
      ukerFraIDag: 30, // samme som under, korrigering
    },
    // 17. Ferdig beregnet, Arbeid 4h onsdag, Syk torsdag-fredag uke 40
    {
      periode: {
        id: "019a6dee-13ba-7996-a2b5-2205d22593d5",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: false, // Kan ikke endres fordi det finnes en korrigering av denne
      },
      ukerFraIDag: 30,
    },
    // 18. Ferdig beregnet, ingen aktiviteter
    {
      periode: {
        id: "019a6dee-0000-7000-a000-00000000000c",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 28,
    },
    // 19. Ferdig beregnet,  Arbeid 4 timer hver onsdag
    {
      periode: {
        id: "019a6dee-0000-7000-a000-00000000000d",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
      ],
      ukerFraIDag: 26,
    },
    // 20. Ferdig beregnet, ingen aktiviteter
    {
      periode: {
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 24,
    },
    // 21. Ferdig beregnet,  Arbeid 4 timer hver onsdag
    {
      periode: {
        id: "019a6dee-0000-7000-a000-00000000000f",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
      ],
      ukerFraIDag: 22,
    },
    // 22. Ferdig beregnet,  ingen aktiviteter
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000010",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      innsendtTidspunktRelativTilPeriodeSlutt: 10,
      ukerFraIDag: 20,
    },
    // 23. Ferdig beregnet, Utdanning onsdag, Jobb tirsdag/torsdag 2h, Syk fredag uke 2
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000011",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
      ],
      ukerFraIDag: 18,
    },
    // 24. Ferdig beregnet, Utdanning onsdag, Jobb tirsdag/torsdag 2h, Syk fredag uke 2
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000012",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
      ],
      ukerFraIDag: 16,
    },
    // 25. Ferdig beregnet, Utdanning onsdag, Jobb tirsdag/torsdag 2h, Syk fredag uke 2
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000013",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT2H" }],
        [{ type: AKTIVITET_TYPE.Syk }],
        null,
        null,
      ],
      ukerFraIDag: 14,
    },
    // 26. Ferdig beregnet, Arbeid 4 timer hver onsdag
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000014",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      aktiviteter: [
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
        null,
        null,
        [{ type: AKTIVITET_TYPE.Arbeid, timer: "PT4H" }],
        null,
        null,
        null,
        null,
      ],
      ukerFraIDag: 12,
    },
    // 27.
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000015",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 10,
    },
    // 28.
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000016",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 8,
    },
    // 29.
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000017",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 6,
    },
    // 30.
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000018",
        status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
        registrertArbeidssoker: true,
        kanSendes: false,
        kanEndres: true,
      },
      ukerFraIDag: 4,
    },
    // 32. Nyeste innsendte meldekort
    {
      periode: {
        id: "019a6dee-0000-7000-a000-000000000019",
        status: RAPPORTERINGSPERIODE_STATUS.TilUtfylling,
        kanSendes: true,
        kanEndres: false,
      },
      ukerFraIDag: 2,
    },

    // 33. Opprettet meldekort
    {
      periode: {
        id: "019a6dee-0000-7000-a000-00000000001a",
        status: RAPPORTERINGSPERIODE_STATUS.TilUtfylling,
        kanSendes: false,
        kanEndres: false, // Kan ikke endres fordi den ikke er innsendt ennå
      },
      ukerFraIDag: 0,
    },
  ],

  [ScenarioType.INGEN_MELDEKORT]: [],
  [ScenarioType.ARBEIDSSOKERSVAR]: (
    [
      {
        ukerFraIDag: 2,
        periode: {
          id: "019a6dee-0000-7000-a001-000000000001",
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: true,
            arsakBrukerHarIkkeSvart: null,
          },
        },
      },
      {
        ukerFraIDag: 4,
        periode: {
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: false,
            arsakBrukerHarIkkeSvart: null,
          },
        },
      },
      {
        ukerFraIDag: 2,
        meldedatoRelativTilPeriodeSlutt: 2,
        periode: {
          originalMeldekortId: "019a6dee-0000-7000-a001-000000000001",
          sisteFristForTrekk: null,
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: null,
            arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.KORRIGERT_MELDEKORT,
          },
        },
      },
      {
        ukerFraIDag: 6,
        periode: {
          type: MELDEKORT_TYPE.ETTERREGISTRERT,
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: null,
            arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
          },
        },
      },
      {
        ukerFraIDag: 8,
        periode: {
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: null,
            arsakBrukerHarIkkeSvart:
              ARBEIDSSOKERSTATUS_AARSAK.DAGPENGER_HAR_IKKE_ANSVAR_FOR_SPORSMAL_OM_ARBEIDSSOKERSTATUS,
          },
        },
      },
      {
        ukerFraIDag: 10,
        meldedatoRelativTilPeriodeSlutt: 30,
        periode: {
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: null,
            arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID,
          },
        },
      },
      {
        ukerFraIDag: 12,
        periode: {
          opprettetAv: OPPRETTET_AV.Arena,
          innsendtTil: INNSENDT_TIL.Arena,
          kanEndres: false,
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: null,
            arsakBrukerHarIkkeSvart:
              ARBEIDSSOKERSTATUS_AARSAK.UKJENT_AARSAK_MELDEKORTET_ER_MIGRERT_FRA_ARENA,
          },
        },
      },
      {
        ukerFraIDag: 14,
        periode: {
          sporsmalOmRegistrertArbeidssoker: {
            svarFraBruker: null,
            arsakBrukerHarIkkeSvart: null,
          },
        },
      },
    ] satisfies PeriodeConfig[]
  ).map((config) => ({
    ...config,
    periode: {
      status: RAPPORTERINGSPERIODE_STATUS.Innsendt,
      kanSendes: false,
      kanEndres: true,
      registrertArbeidssoker: null,
      innsendtTil: INNSENDT_TIL.Dagpenger,
      ...config.periode,
    },
  })),
};

// TODO: Legg til klokkeslett på innsendtTidspunkt
// Default meldedato og innsendtTidspunkt er 1 dag etter tilOgMed
function lagMeldedatoer(
  meldekort: Partial<IRapporteringsperiode>,
  tilOgMed: string,
  meldedatoRelativTilPeriodeSlutt?: number | null,
  innsendtTidspunktRelativTilPeriodeSlutt?: number | null,
): {
  meldedato: string | null;
  innsendtTidspunkt: string | null;
} {
  let { meldedato, innsendtTidspunkt } = meldekort;
  const { status } = meldekort;

  // Hvis meldekort ikke er innsendt, skal meldedato og innsendtTidspunkt være null
  if (status === RAPPORTERINGSPERIODE_STATUS.TilUtfylling) {
    return {
      meldedato: null,
      innsendtTidspunkt: null,
    };
  }

  if (
    !meldedato &&
    meldedatoRelativTilPeriodeSlutt !== null &&
    meldedatoRelativTilPeriodeSlutt !== undefined
  ) {
    meldedato = format(addDays(new Date(tilOgMed), meldedatoRelativTilPeriodeSlutt), "yyyy-MM-dd");
  }

  if (
    !innsendtTidspunkt &&
    innsendtTidspunktRelativTilPeriodeSlutt !== null &&
    innsendtTidspunktRelativTilPeriodeSlutt !== undefined
  ) {
    const baseDate = addDays(new Date(tilOgMed), innsendtTidspunktRelativTilPeriodeSlutt);
    // Legg til realistisk tidspunkt (14:30 UTC)
    baseDate.setUTCHours(14, 30, 0, 0);
    innsendtTidspunkt = baseDate.toISOString();
  }

  // For innsendte meldekort uten eksplisitt dato, sett default
  if (!meldedato && !innsendtTidspunkt && tilOgMed) {
    const defaultDate = addDays(new Date(tilOgMed), 1);
    // Legg til realistisk tidspunkt (10:15 UTC)
    defaultDate.setUTCHours(10, 15, 0, 0);
    return {
      meldedato: format(addDays(tilOgMed, 1), "yyyy-MM-dd"),
      innsendtTidspunkt: defaultDate.toISOString(),
    };
  }

  if (meldedato && !innsendtTidspunkt) {
    const timestampDate = new Date(meldedato);
    // Legg til realistisk tidspunkt (12:45 UTC)
    timestampDate.setUTCHours(12, 45, 0, 0);
    return { meldedato, innsendtTidspunkt: timestampDate.toISOString() };
  }

  if (!meldedato && innsendtTidspunkt) {
    return {
      meldedato: format(innsendtTidspunkt, "yyyy-MM-dd"),
      innsendtTidspunkt: innsendtTidspunkt,
    };
  }

  return {
    meldedato: meldedato ?? null,
    innsendtTidspunkt: innsendtTidspunkt ?? null,
  };
}

/**
 * Bygger komplette rapporteringsperioder fra periode-konfigurasjon
 */
function byggRapporteringsperioderFraKonfigurasjon(
  periodedeConfigs: PeriodeConfig[],
  person: IPerson,
  saksbehandler: ISaksbehandler,
): IRapporteringsperiode[] {
  const rapporteringsperioder: IRapporteringsperiode[] = [];

  periodedeConfigs.forEach(
    ({
      periode,
      ukerFraIDag,
      aktiviteter,
      meldedatoRelativTilPeriodeSlutt,
      innsendtTidspunktRelativTilPeriodeSlutt,
      rolle = ROLLE.Bruker,
    }) => {
      const dagensDato = new Date();
      const startDato =
        ukerFraIDag >= 0
          ? subWeeks(dagensDato, ukerFraIDag)
          : addWeeks(dagensDato, Math.abs(ukerFraIDag));
      const { fraOgMed, tilOgMed } = lagPeriodeDatoFor(startDato);

      const dager = lagDager().map((dag, index) => {
        const dato = format(addDays(new Date(fraOgMed), index), "yyyy-MM-dd");

        return {
          ...dag,
          dato,
          aktiviteter:
            aktiviteter?.[index]?.map(({ type, timer = null }) => ({
              id: uuidv7(),
              type,
              timer,
            })) ?? [],
        };
      });

      const rapporteringsperiode = lagRapporteringsperiode(
        {
          ...periode,
          periode: { fraOgMed, tilOgMed },
          kilde: {
            rolle,
            ident: rolle === ROLLE.Bruker ? person.ident : saksbehandler.onPremisesSamAccountName,
          },
          dager,
          ...lagMeldedatoer(
            periode,
            tilOgMed,
            meldedatoRelativTilPeriodeSlutt,
            innsendtTidspunktRelativTilPeriodeSlutt,
          ),
        },
        person,
      );

      rapporteringsperioder.push(rapporteringsperiode);
    },
  );

  return rapporteringsperioder;
}

/**
 * Hent rapporteringsperioder for person basert på scenario-type
 */
export function hentRapporteringsperioderForScenario(
  scenario: ScenarioType,
  person: IPerson,
  saksbehandler: ISaksbehandler,
): IRapporteringsperiode[] {
  const config = SCENARIO_CONFIGS[scenario];
  if (!config) {
    console.warn(`Unknown scenario: ${scenario}, falling back to BEREGNING_FEILET`);
    return byggRapporteringsperioderFraKonfigurasjon(
      SCENARIO_CONFIGS[ScenarioType.BEREGNING_FEILET],
      person,
      saksbehandler,
    );
  }

  return byggRapporteringsperioderFraKonfigurasjon(config, person, saksbehandler);
}
