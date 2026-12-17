import { erPeriodeEtterregistrert } from "~/components/meldekort-liste/components/rad/MeldekortRad.helpers";
import type { IMeldekortHovedside } from "~/sanity/sider/hovedside/types";
import { sanityTekst } from "~/sanity/utils";
import type { ABTestVariant } from "~/utils/ab-test.utils";
import {
  ANSVARLIG_SYSTEM,
  ARBEIDSSOKERSTATUS_AARSAK,
  INNSENDT_TIL,
  ROLLE,
} from "~/utils/constants";
import { dagerForSent, erMeldekortSendtForSent } from "~/utils/rapporteringsperiode.utils";
import type {
  ArbeidssokerstatusAarsak,
  IRapporteringsperiode,
  TAnsvarligSystem,
} from "~/utils/types";

type ArbeidssokerAarsakTekster = Pick<
  IMeldekortHovedside["utvidetVisning"],
  | "korrigertMeldekort"
  | "etterregistrertMeldekort"
  | "ikkeIDagpengesystemet"
  | "periodeIFortid"
  | "migrertFraArena"
>;

const ARBEIDSSOKERSTATUS_AARSAK_SANITY_FELT: Record<
  ArbeidssokerstatusAarsak,
  keyof ArbeidssokerAarsakTekster
> = {
  [ARBEIDSSOKERSTATUS_AARSAK.KORRIGERT_MELDEKORT]: "korrigertMeldekort",
  [ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT]: "etterregistrertMeldekort",
  [ARBEIDSSOKERSTATUS_AARSAK.DAGPENGER_HAR_IKKE_ANSVAR_FOR_SPORSMAL_OM_ARBEIDSSOKERSTATUS]:
    "ikkeIDagpengesystemet",
  [ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID]: "periodeIFortid",
  [ARBEIDSSOKERSTATUS_AARSAK.UKJENT_AARSAK_MELDEKORTET_ER_MIGRERT_FRA_ARENA]: "migrertFraArena",
};

interface BeskjedIUtvidetInfo {
  id: string;
  tekst: string;
  color: "info" | "warning";
}

export function hentArbeidssokerVisning(periode: IRapporteringsperiode): {
  svar: boolean | null;
  arsak: ArbeidssokerstatusAarsak | null;
  brukerNyttFormat: boolean;
} {
  const sporsmal = periode.sporsmalOmRegistrertArbeidssoker;
  const brukerNyttFormat = sporsmal != null;

  if (periode.innsendtTil === INNSENDT_TIL.Arena) {
    return {
      svar: null,
      arsak: ARBEIDSSOKERSTATUS_AARSAK.UKJENT_AARSAK_MELDEKORTET_ER_MIGRERT_FRA_ARENA,
      brukerNyttFormat,
    };
  }

  const svar = (sporsmal ? sporsmal.svarFraBruker : periode.registrertArbeidssoker) ?? null;
  const arsak = svar !== null ? null : (sporsmal?.arsakBrukerHarIkkeSvart ?? null);

  return { svar, arsak, brukerNyttFormat };
}

/**
 * Sjekker om meldekortet kan endres av saksbehandler
 */
export function kanMeldekortEndres(
  periode: IRapporteringsperiode,
  ansvarligSystem: TAnsvarligSystem,
): boolean {
  return periode.kanEndres && ansvarligSystem === ANSVARLIG_SYSTEM.DP;
}

/**
 * Sjekker om meldekortet er korrigert
 */
export function erMeldekortKorrigert(periode: IRapporteringsperiode): boolean {
  return !!periode.originalMeldekortId;
}

/**
 * Sjekker om kilden er en saksbehandler
 */
export function erKildeSaksbehandler(periode: IRapporteringsperiode): boolean {
  return periode?.kilde?.rolle === ROLLE.Saksbehandler;
}

/**
 * Returnerer riktig pluralisering av "dag" basert på antall
 */
export function pluraliserDager(antall: number | null): string {
  if (antall === null) return "dag";
  const absolutt = Math.abs(antall);
  return absolutt !== 1 ? "dager" : "dag";
}

export function hentBeskjederForUtvidetInfo({
  periode,
  ansvarligSystem,
  variant,
  varsler,
  utvidetVisning,
  belopSamsvarerIkke,
}: {
  periode: IRapporteringsperiode;
  ansvarligSystem: TAnsvarligSystem;
  variant?: ABTestVariant;
  varsler?: IMeldekortHovedside["varsler"];
  utvidetVisning?: ArbeidssokerAarsakTekster;
  belopSamsvarerIkke: boolean;
}): BeskjedIUtvidetInfo[] {
  const beskjeder: BeskjedIUtvidetInfo[] = [];
  const { arsak, brukerNyttFormat } = hentArbeidssokerVisning(periode);

  if (arsak) {
    const felt = ARBEIDSSOKERSTATUS_AARSAK_SANITY_FELT[arsak];
    beskjeder.push({
      id: "arbeidssokerAarsak",
      tekst: sanityTekst(utvidetVisning?.[felt], `hovedside.utvidetVisning.${felt}`),
      color: "info",
    });
  }

  if (erMeldekortSendtForSent(periode)) {
    const antallDagerForSent = dagerForSent(periode);
    beskjeder.push({
      id: "forSentInnsendt",
      tekst: sanityTekst(varsler?.forSentInnsendt, "hovedside.varsler.forSentInnsendt")
        .replace("{{antall}}", String(antallDagerForSent))
        .replace("{{dager}}", pluraliserDager(antallDagerForSent)),
      color: "warning",
    });
  }

  if (!brukerNyttFormat && !arsak && erPeriodeEtterregistrert(periode)) {
    beskjeder.push({
      id: "etterregistrert",
      tekst: sanityTekst(varsler?.etterregistrert, "hovedside.varsler.etterregistrert"),
      color: "info",
    });
  }

  if (variant === "B" && !kanMeldekortEndres(periode, ansvarligSystem) && !arsak) {
    beskjeder.push({
      id: "kanIkkeEndres",
      tekst: sanityTekst(varsler?.kanIkkeEndres, "hovedside.varsler.kanIkkeEndres"),
      color: "info",
    });
  }

  if (belopSamsvarerIkke) {
    beskjeder.push({
      id: "belopSamsvarerIkke",
      tekst: sanityTekst(varsler?.belopSamsvarerIkke, "hovedside.varsler.belopSamsvarerIkke"),
      color: "warning",
    });
  }

  return beskjeder;
}
