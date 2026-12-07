import { Button, Table, Tag } from "@navikt/ds-react";
import { format } from "date-fns";
import { Link as RouterLink } from "react-router";

import type { IMeldekortHovedside } from "~/sanity/sider/hovedside/types";
import { sanityTekst } from "~/sanity/utils";
import type { ABTestVariant } from "~/utils/ab-test.utils";
import { buildVariantURL } from "~/utils/ab-test.utils";
import { erMeldekortInnenforBehandlingsperiode } from "~/utils/behandlinger.utils";
import type {
  IBehandlingsresultatPeriodeMedMeta,
  IPengeVerdi,
} from "~/utils/behandlingsresultat.types";
import { DatoFormat, formatterDato, formatterDatoUTC } from "~/utils/dato.utils";
import type { IRapporteringsperiode, TAnsvarligSystem } from "~/utils/types";

import { Beskjed } from "./components/Beskjed";
import { DetailRow } from "./components/DetailRow";
import { TruncatedText } from "./components/TruncatedText";
import {
  erKildeSaksbehandler,
  erMeldekortKorrigert,
  hentArbeidssokerVisning,
  hentBeskjederForUtvidetInfo,
  kanMeldekortEndres,
} from "./UtvidetInfo.helpers";
import styles from "./utvidetInfo.module.css";

interface IProps {
  kanRedigere: boolean;
  periode: IRapporteringsperiode;
  originaltMeldekort?: IRapporteringsperiode;
  personId?: string;
  ansvarligSystem: TAnsvarligSystem;
  variant?: ABTestVariant;
  behandlinger?: IBehandlingsresultatPeriodeMedMeta<IPengeVerdi>[];
  hovedsideData?: IMeldekortHovedside | null;
}

const NOK = new Intl.NumberFormat("nb-NO", { style: "currency", currency: "NOK" });

export function UtvidetInfo({
  kanRedigere,
  periode,
  personId,
  ansvarligSystem,
  variant = null,
  behandlinger,
  hovedsideData,
}: IProps) {
  // Periode states
  const { svar: arbeidssokerSvar, skalVise: skalViseArbeidssoker } =
    hentArbeidssokerVisning(periode);
  const erKorrigert = erMeldekortKorrigert(periode);
  const kanEndres = kanMeldekortEndres(periode, ansvarligSystem);
  const erSaksbehandler = erKildeSaksbehandler(periode);
  const useVariantLabels = variant === "B";

  const labels = hovedsideData?.utvidetVisning?.infoLabels;
  const tabellTittel = sanityTekst(
    hovedsideData?.utvidetVisning?.tabellTittel,
    "hovedside.utvidetVisning.tabellTittel",
  );
  const korrigerKnapp = sanityTekst(
    hovedsideData?.knapper?.korrigerMeldekort,
    "hovedside.knapper.korrigerMeldekort",
  );

  const korrigerUrl = buildVariantURL(
    `/person/${personId}/periode/${periode.id}/korriger`,
    variant ?? null,
  );

  const formatDato = (dato: string) =>
    formatterDato({
      dato,
      format: DatoFormat.DagMndAarLang,
    });

  const formatDatoUTC = (dato: string) =>
    formatterDatoUTC({
      dato,
      format: DatoFormat.DagMndAarLang,
    });

  // Sjekk behandlingsinfo
  const harBehandling =
    behandlinger?.length === 1 && erMeldekortInnenforBehandlingsperiode(periode, behandlinger[0]);

  const belopSamsvarerIkke =
    (behandlinger && behandlinger.length > 1) ||
    (behandlinger &&
      behandlinger.length > 0 &&
      !erMeldekortInnenforBehandlingsperiode(periode, behandlinger[0]));

  const beskjeder = hentBeskjederForUtvidetInfo({
    periode,
    ansvarligSystem,
    variant,
    varsler: hovedsideData?.varsler,
    utvidetVisning: hovedsideData?.utvidetVisning,
    belopSamsvarerIkke: Boolean(belopSamsvarerIkke),
  });

  return (
    <div className={styles.root}>
      {/* Informasjonstabell */}
      <Table size="small" className={styles.detaljer}>
        <caption className="sr-only">{tabellTittel}</caption>
        <colgroup>
          <col style={{ width: "50%" }} />
          <col style={{ width: "50%" }} />
        </colgroup>
        <Table.Body>
          {/* Dato og innsendings-info */}
          {periode.meldedato && (
            <DetailRow
              label={sanityTekst(
                labels?.meldedato,
                "hovedside.utvidetVisning.infoLabels.meldedato",
              )}
            >
              {formatDato(periode.meldedato)}
            </DetailRow>
          )}

          {periode.innsendtTidspunkt && (
            <DetailRow
              label={
                erKorrigert
                  ? sanityTekst(
                      labels?.datoForKorrigering,
                      "hovedside.utvidetVisning.infoLabels.datoForKorrigering",
                    )
                  : sanityTekst(
                      labels?.datoForInnsending,
                      "hovedside.utvidetVisning.infoLabels.datoForInnsending",
                    )
              }
            >
              {formatDatoUTC(periode.innsendtTidspunkt)}
            </DetailRow>
          )}

          {(erKorrigert || erSaksbehandler) && (
            <DetailRow
              label={
                erKorrigert
                  ? sanityTekst(
                      labels?.korrigertAv,
                      "hovedside.utvidetVisning.infoLabels.korrigertAv",
                    )
                  : sanityTekst(
                      labels?.innsendtAv,
                      "hovedside.utvidetVisning.infoLabels.innsendtAv",
                    )
              }
            >
              {erSaksbehandler ? periode.kilde?.ident : periode.kilde?.rolle}
            </DetailRow>
          )}

          {/* Begrunnelse */}
          {periode.begrunnelse && (
            <DetailRow
              label={sanityTekst(
                labels?.begrunnelse?.label,
                "hovedside.utvidetVisning.infoLabels.begrunnelse.label",
              )}
              alignTop
            >
              <TruncatedText
                text={periode.begrunnelse}
                visMer={labels?.begrunnelse?.visMer}
                visMindre={labels?.begrunnelse?.visMindre}
              />
            </DetailRow>
          )}

          {/* Arbeidssøker-spørsmål */}
          {skalViseArbeidssoker && (
            <DetailRow
              label={sanityTekst(
                labels?.svarPaaArbeidssoekerregistrering,
                "hovedside.utvidetVisning.infoLabels.svarPaaArbeidssoekerregistrering",
              )}
            >
              {arbeidssokerSvar !== null ? (
                <Tag
                  size="small"
                  variant="outline"
                  data-color={arbeidssokerSvar ? "success" : "danger"}
                >
                  {arbeidssokerSvar ? "Ja" : "Nei"}
                </Tag>
              ) : (
                "–"
              )}
            </DetailRow>
          )}

          {/* Behandlingsbeløp */}
          {harBehandling && (
            <>
              <DetailRow
                label={sanityTekst(
                  labels?.beregnetBruttobelop,
                  "hovedside.utvidetVisning.infoLabels.beregnetBruttobelop",
                )}
              >
                {behandlinger!.map((behandling) => (
                  <span key={behandling.id}>{NOK.format(behandling.verdi.verdi)} </span>
                ))}
              </DetailRow>
              <DetailRow
                label={sanityTekst(
                  labels?.periodenBeregningenGjelderFor,
                  "hovedside.utvidetVisning.infoLabels.periodenBeregningenGjelderFor",
                )}
              >
                {behandlinger!.map((behandling) => (
                  <span key={behandling.id}>
                    {behandling.gyldigFraOgMed &&
                      `${format(new Date(behandling.gyldigFraOgMed), "dd.MM.yyyy")} - `}
                    {behandling.gyldigTilOgMed &&
                      `${format(new Date(behandling.gyldigTilOgMed), "dd.MM.yyyy")} `}
                  </span>
                ))}
              </DetailRow>
            </>
          )}
        </Table.Body>
      </Table>

      {/* Varsler */}
      {beskjeder.map(({ id, tekst, color }) => (
        <Beskjed key={id} color={color}>
          {tekst}
        </Beskjed>
      ))}

      {/* Korriger-knapp */}
      {kanRedigere && (useVariantLabels || kanEndres) && (
        <div>
          {useVariantLabels && !kanEndres ? (
            <Button className={styles.korrigerKnapp} size="small" disabled>
              {korrigerKnapp}
            </Button>
          ) : (
            <Button
              as={RouterLink}
              to={korrigerUrl}
              reloadDocument
              className={styles.korrigerKnapp}
              size="small"
            >
              {korrigerKnapp}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
