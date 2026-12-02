import type { SetupWorker } from "msw/browser";

import type {
  AKTIVITET_TYPE,
  ANSVARLIG_SYSTEM,
  ARBEIDSSOKERSTATUS_AARSAK,
  DATA_TYPE,
  KJONN,
  MELDEKORT_TYPE,
  OPPRETTET_AV,
  RAPPORTERING_TYPE,
  ROLLE,
} from "./constants";
import { ARBEIDSSOKERPERIODE_STATUS, RAPPORTERINGSPERIODE_STATUS } from "./constants";
import type { IRapporteringsperiode, ISendInnMeldekort } from "./meldekort.schema";

export type {
  IAktivitet,
  IKilde,
  IKorrigerMeldekort,
  IPeriode,
  IRapporteringsperiode,
  IRapporteringsperiodeDag,
  ISendInnMeldekort,
  ISporsmalOmRegistrertArbeidssoker,
} from "./meldekort.schema";

declare global {
  interface Window {
    env: IEnv;
    nativeFetch: typeof fetch;
    customFetch: (url: URL, abortController: AbortController) => Promise<Response>;
    worker: SetupWorker;
  }
}

interface INetworkResponseSuccess<T> {
  status: "success";
  data?: T;
  id?: string;
}

interface INetworkResponseError {
  status: "error";
  error: {
    statusCode: number;
    statusText: string;
  };
  id?: string;
}

export type INetworkResponse<T = void> = INetworkResponseSuccess<T> | INetworkResponseError;

/**
 * Brukes av backend for standardisert feilhåndtering
 */
export interface IHttpProblem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance: string;
  errorType?: string;
  correlationId: string;
  perioder?: unknown[];
}

export type TAktivitetType = (typeof AKTIVITET_TYPE)[keyof typeof AKTIVITET_TYPE];

export type TRapporteringsperiodeStatus =
  (typeof RAPPORTERINGSPERIODE_STATUS)[keyof typeof RAPPORTERINGSPERIODE_STATUS];

export type TRapporteringstype = (typeof RAPPORTERING_TYPE)[keyof typeof RAPPORTERING_TYPE];

export type TOpprettetAv = (typeof OPPRETTET_AV)[keyof typeof OPPRETTET_AV];

export type TRolle = (typeof ROLLE)[keyof typeof ROLLE];

export type TAnsvarligSystem = (typeof ANSVARLIG_SYSTEM)[keyof typeof ANSVARLIG_SYSTEM];

export type TKjonn = (typeof KJONN)[keyof typeof KJONN];

export type TMeldekortType = (typeof MELDEKORT_TYPE)[keyof typeof MELDEKORT_TYPE];

export type TArbeidssokerperiodeStatus =
  (typeof ARBEIDSSOKERPERIODE_STATUS)[keyof typeof ARBEIDSSOKERPERIODE_STATUS];

export type ArbeidssokerstatusAarsak =
  (typeof ARBEIDSSOKERSTATUS_AARSAK)[keyof typeof ARBEIDSSOKERSTATUS_AARSAK];

export type TDataType = (typeof DATA_TYPE)[keyof typeof DATA_TYPE];

export interface IArbeidssokerperiode {
  periodeId: string; // UUID
  ident: string;
  startDato: string; // LocalDateTime ISO-format
  sluttDato: string | null; // LocalDateTime ISO-format. Nullable
  status: TArbeidssokerperiodeStatus;
}

export interface ITilUtfyllingMeldekort extends IRapporteringsperiode {
  status: (typeof RAPPORTERINGSPERIODE_STATUS)["TilUtfylling"];
}

export interface IBrukerInnsendtMeldekort extends IRapporteringsperiode {
  status: (typeof RAPPORTERINGSPERIODE_STATUS)["Innsendt"];
  begrunnelse?: string;
  kilde: {
    rolle: (typeof ROLLE)["Bruker"];
    ident: string;
  };
}

export interface ISaksbehandlerInnsendtMeldekort extends IRapporteringsperiode {
  status: (typeof RAPPORTERINGSPERIODE_STATUS)["Innsendt"];
  begrunnelse: string;
  kilde: {
    rolle: (typeof ROLLE)["Saksbehandler"];
    ident: string;
  };
}

export type Meldekort = ISendInnMeldekort | ITilUtfyllingMeldekort;

export interface IPerson {
  ident: string;
  fornavn: string;
  etternavn: string;
  mellomnavn?: string;
  statsborgerskap?: string;
  ansvarligSystem: TAnsvarligSystem;
  fodselsdato?: string;
  kjonn?: TKjonn;
}

export const boolskeVerdier = ["true", "false"] as const;

export type TrueOrFalse = (typeof boolskeVerdier)[number];

export interface IEnv {
  DP_MELDEKORT_TOKEN?: string;
  DP_MELDEKORT_URL: string;
  DP_MELDEKORT_AUDIENCE: string;
  DP_BEHANDLING_URL: string;
  MICROSOFT_TOKEN?: string;
  SAKSBEHANDLER_GRUPPE?: string;
  LES_GRUPPE?: string;
  IS_LOCALHOST: TrueOrFalse;
  USE_MSW: TrueOrFalse;
  NODE_ENV?: "development" | "test" | "production";
  FARO_URL: string;
  GITHUB_SHA?: string;
  RUNTIME_ENVIRONMENT: "development" | "demo" | "production";
  SANITY_DATASETT: string;
  SANITY_TOKEN?: string;
}

export interface ISaksbehandler {
  onPremisesSamAccountName: string; // Dette er saksbehandlerIdent
  givenName: string;
  displayName: string;
  mail: string;
  groups: string[];
}
