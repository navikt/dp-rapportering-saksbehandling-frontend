import { Button, DatePicker, Textarea } from "@navikt/ds-react";
import { BodyLong, BodyShort, Heading } from "@navikt/ds-react";
import { format } from "date-fns";
import { useEffect, useRef, useState } from "react";
import { useFetcher, useLoaderData, useNavigate, useRouteLoaderData } from "react-router";
import invariant from "tiny-invariant";

import { AktivitetsTabell } from "~/components/tabeller/aktivitets-tabell/AktivitetsTabell";
import { Kalender } from "~/components/tabeller/kalender/Kalender";
import Valideringsfeil from "~/components/valideringsfeil/Valideringsfeil";
import { useToast } from "~/context/toast-context";
import { useMeldekortSkjema } from "~/hooks/useMeldekortSkjema";
import { BekreftModal } from "~/modals/BekreftModal";
import { logger } from "~/models/logger.server";
import { hentPeriode } from "~/models/rapporteringsperiode.server";
import { hentSaksbehandler, krevSaksbehandlerTilgang } from "~/models/saksbehandler.server";
import { sanityClient } from "~/sanity/client";
import { korrigerQuery } from "~/sanity/sider/korriger/queries";
import type { IMeldekortKorriger } from "~/sanity/sider/korriger/types";
import { sanityTekst } from "~/sanity/utils";
import stylesOriginal from "~/styles/route-styles/korriger.module.css";
import stylesVariantB from "~/styles/route-styles/korrigerVariantB.module.css";
import { getABTestVariant } from "~/utils/ab-test.server";
import { MODAL_ACTION_TYPE, QUERY_PARAMS, ROLLE } from "~/utils/constants";
import { DatoFormat, formatterDato, formatterDatoUTC, ukenummer } from "~/utils/dato.utils";
import { addDemoParamsToURL, buildURLWithDemoParams } from "~/utils/demo-params.utils";
import {
  type IKorrigertDag,
  konverterTimerFraISO8601Varighet,
  konverterTimerTilISO8601Varighet,
} from "~/utils/korrigering.utils";
import type { IKorrigerMeldekort, IRapporteringsperiode } from "~/utils/types";
import { erToggleAktiv, FEATURE_TOGGLES } from "~/utils/unleash.server";

import type { Route } from "./+types/person.$personId.periode.$periodeId.korriger";

export async function loader({ request, params }: Route.LoaderArgs) {
  invariant(params.personId, "rapportering-feilmelding-person-id-mangler-i-url");
  invariant(params.periodeId, "rapportering-feilmelding-periode-id-mangler-i-url");
  const personId = params.personId;

  const saksbehandler = await hentSaksbehandler(request);
  krevSaksbehandlerTilgang(saksbehandler, "Du har ikke tilgang til å korrigere meldekort");

  const periode = await hentPeriode<IRapporteringsperiode>(request, personId, params.periodeId);
  const variant = getABTestVariant(request);
  const skalJusteringVisningAvSpm5 = await erToggleAktiv(FEATURE_TOGGLES.justeringAvSpm5);

  let korrigerData: IMeldekortKorriger | null = null;
  try {
    korrigerData = await sanityClient.fetch<IMeldekortKorriger>(korrigerQuery);
  } catch (error) {
    logger.error(
      `Kunne ikke hente korriger-data fra Sanity for person.${personId}.periode.${params.periodeId}.korriger`,
      {
        error,
        route: "korriger",
        metric: "sanity_fetch_failed",
      },
    );
  }

  return {
    periode,
    saksbehandler,
    personId,
    variant,
    korrigerData,
    skalJusteringVisningAvSpm5,
  };
}

export default function Periode() {
  const { periode, saksbehandler, personId, variant, korrigerData, skalJusteringVisningAvSpm5 } =
    useLoaderData<typeof loader>();
  const rootData = useRouteLoaderData("root");
  const fetcher = useFetcher();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const styles = variant === "B" ? stylesVariantB : stylesOriginal;

  const tekster = korrigerData;
  const skjermleserStatus =
    rootData?.sanityData?.varsler?.skjermleserStatus ?? tekster?.skjermleserStatus;

  const varslerData = rootData?.sanityData?.varsler;
  const bekreftModalTekster = rootData?.sanityData?.bekreftModal;

  const isMountedRef = useRef(true);

  const [korrigerteDager, setKorrigerteDager] = useState<IKorrigertDag[]>(
    periode.dager.map(konverterTimerFraISO8601Varighet),
  );

  const initialMeldedato = periode.meldedato ? new Date(periode.meldedato) : undefined;

  // Cleanup ved unmount eller navigering
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Håndter suksess eller feil etter submit
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && isMountedRef.current) {
      if (fetcher.data.error) {
        // Vis error toast med detaljert informasjon
        const title =
          fetcher.data.title ??
          sanityTekst(
            varslerData?.feil.correctionFailedTitle,
            "varsler.feil.correctionFailedTitle",
          );
        let message = fetcher.data.detail;
        if (fetcher.data.correlationId) {
          const errorText = sanityTekst(varslerData?.feil.errorText, "varsler.feil.errorText");
          const errorMessage = errorText.replace("{{id}}", fetcher.data.correlationId);
          message = message ? `${message}\n\n${errorMessage}` : errorMessage;
        }
        showError(title, message);
      } else if (fetcher.data.success) {
        // Vis toast først, deretter naviger
        showSuccess(
          sanityTekst(varslerData?.suksess.correctedSuccess, "varsler.suksess.correctedSuccess"),
        );
        setTimeout(() => {
          if (isMountedRef.current) {
            navigate(fetcher.data.redirectUrl);
          }
        }, 500); // Kort delay slik at toast rekker å vises
      }
    }
  }, [fetcher.state, fetcher.data, showSuccess, showError, navigate, varslerData]);

  const handleSubmit = () => {
    // Send kun IKorrigerMeldekort felter - ikke hele IRapporteringsperiode
    // Dette unngår at API-ruten feiltolker requesten som en oppdatering
    const korrigertPeriode: IKorrigerMeldekort = {
      ident: periode.ident,
      originalMeldekortId: periode.id,
      periode: periode.periode,
      dager: korrigerteDager.map(konverterTimerTilISO8601Varighet),
      kilde: {
        rolle: ROLLE.Saksbehandler,
        ident: saksbehandler.onPremisesSamAccountName,
      },
      begrunnelse: skjema.state.begrunnelse,
      meldedato: skjema.state.valgtDato
        ? format(skjema.state.valgtDato, "yyyy-MM-dd")
        : periode.meldedato!,
      ...(skalJusteringVisningAvSpm5 && {
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: null,
          arsakBrukerHarIkkeSvart:
            periode.sporsmalOmRegistrertArbeidssoker?.arsakBrukerHarIkkeSvart ?? null,
        },
      }),
    };

    const actionUrl = new URL("/api/rapportering", window.location.origin);
    addDemoParamsToURL(actionUrl);

    fetcher.submit(
      { rapporteringsperiode: JSON.stringify(korrigertPeriode), personId },
      { method: "post", action: actionUrl.pathname + actionUrl.search },
    );
  };

  const handleCancel = () => {
    const cancelUrl = buildURLWithDemoParams(`/person/${personId}/perioder`, {
      [QUERY_PARAMS.AAR]: new Date(periode.periode.fraOgMed).getFullYear().toString(),
      [QUERY_PARAMS.RAPPORTERINGSID]: periode.id,
    });
    navigate(cancelUrl);
  };

  const skjema = useMeldekortSkjema({
    periode,
    dager: korrigerteDager,
    setKorrigerteDager: setKorrigerteDager,
    onSubmit: handleSubmit,
    onCancel: handleCancel,
    isKorrigering: true,
    initialMeldedato,
    initialBegrunnelse: "",
    originalData: {
      meldedato: periode.meldedato,
      dager: periode.dager,
    },
  });

  const { fraOgMed, tilOgMed } = periode.periode;
  const formattertFraOgMed = formatterDato({ dato: fraOgMed, format: DatoFormat.Kort });
  const formattertTilOgMed = formatterDato({ dato: tilOgMed, format: DatoFormat.Kort });
  const erKorrigering = !!periode.originalMeldekortId;
  const uker = ukenummer(periode);
  const periode_tekst = `${formattertFraOgMed} - ${formattertTilOgMed}`;

  // Format innsendtTidspunkt for display
  const formattertInnsendtTidspunkt = periode.innsendtTidspunkt
    ? formatterDatoUTC({ dato: periode.innsendtTidspunkt })
    : "";

  // Template-replacement for tekster
  const underoverskrift = sanityTekst(tekster?.underoverskrift, "korriger.underoverskrift")
    .replace("{{uker}}", String(uker))
    .replace("{{uke}}", String(uker))
    .replace("{{periode}}", periode_tekst);

  const innsendtDatoTekst = sanityTekst(
    tekster?.gjeldendeMeldekort?.innsendtDato,
    "korriger.gjeldendeMeldekort.innsendtDato",
  ).replace("{{dato}}", formattertInnsendtTidspunkt);

  return (
    <div className={styles.korrigeringContainer}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {fetcher.state === "submitting" &&
          sanityTekst(skjermleserStatus?.senderInn, "korriger.skjermleserStatus.senderInn")}
        {fetcher.state === "loading" &&
          sanityTekst(skjermleserStatus?.behandler, "korriger.skjermleserStatus.behandler")}
        {fetcher.state === "idle" &&
          fetcher.data &&
          fetcher.data.error &&
          sanityTekst(skjermleserStatus?.feilet, "korriger.skjermleserStatus.feilet")}
        {fetcher.state === "idle" &&
          fetcher.data &&
          !fetcher.data.error &&
          sanityTekst(skjermleserStatus?.suksess, "korriger.skjermleserStatus.suksess")}
      </div>
      <div className={styles.hvitContainer}>
        <div className={styles.maxWidth900}>
          <Heading level="1" size="medium">
            {sanityTekst(tekster?.overskrift, "korriger.overskrift")}
          </Heading>
          <BodyLong size="small">{underoverskrift}</BodyLong>
        </div>

        <div className={`${styles.meldekortSeksjon} ${styles.maxWidth900}`}>
          <div className={styles.header}>
            <Heading level="2" size="small">
              {sanityTekst(
                tekster?.gjeldendeMeldekort?.overskrift,
                "korriger.gjeldendeMeldekort.overskrift",
              )}
            </Heading>
            <BodyLong size="small">{innsendtDatoTekst}</BodyLong>
          </div>
          <div className={styles.kalenderOgBegrunnelseWrapper}>
            <div className={styles.kalenderContainer}>
              <Kalender periode={periode} variant={variant} />
            </div>

            {periode.begrunnelse && (
              <div className={styles.begrunnelseSeksjon}>
                <Heading level="3" size="xsmall">
                  {erKorrigering
                    ? sanityTekst(
                        tekster?.gjeldendeMeldekort?.begrunnelseOverskrift?.korrigering,
                        "korriger.gjeldendeMeldekort.begrunnelseOverskrift.korrigering",
                      )
                    : sanityTekst(
                        tekster?.gjeldendeMeldekort?.begrunnelseOverskrift?.manuellInnsending,
                        "korriger.gjeldendeMeldekort.begrunnelseOverskrift.manuellInnsending",
                      )}
                </Heading>
                <BodyShort size="small" className={styles.kompaktTekst}>
                  {periode.begrunnelse}
                </BodyShort>
              </div>
            )}
          </div>
        </div>
      </div>

      <fetcher.Form
        className={styles.hvitContainer}
        aria-label="Korrigeringsverktøy"
        action="/api/rapportering"
        method="post"
        ref={skjema.refs.formRef}
        onSubmit={skjema.handlers.handleSubmit}
        noValidate
      >
        <div className="sr-only" aria-live="polite">
          {sanityTekst(
            tekster?.korrigeringsskjema?.skjermleserHint,
            "korriger.korrigeringsskjema.skjermleserHint",
          )}
        </div>
        <div className={`${styles.skjema} ${styles.maxWidth900}`}>
          <div>
            <Heading level="2" size="small">
              {sanityTekst(
                tekster?.korrigeringsskjema?.overskrift,
                "korriger.korrigeringsskjema.overskrift",
              )}
            </Heading>
            <BodyShort size="small" className="sr-only">
              {sanityTekst(
                tekster?.korrigeringsskjema?.skjermleserHint,
                "korriger.korrigeringsskjema.skjermleserHint",
              )}
            </BodyShort>
          </div>
          <div ref={skjema.refs.aktiviteterRef} tabIndex={-1}>
            <AktivitetsTabell
              dager={korrigerteDager}
              setKorrigerteDager={skjema.handlers.handleSetKorrigerteDager}
              periode={periode.periode}
              variant={variant}
              isKorrigering={true}
            />
          </div>
          <div className={styles.annenInfo}>
            <DatePicker {...skjema.datepicker.datepickerProps}>
              <DatePicker.Input
                {...skjema.datepicker.inputProps}
                label={sanityTekst(
                  tekster?.korrigeringsskjema?.datovelgerLabel,
                  "korriger.korrigeringsskjema.datovelgerLabel",
                )}
                placeholder="dd.mm.åååå"
                size="small"
                onBlur={skjema.handlers.handleMeldedatoBlur}
              />
            </DatePicker>
            <Textarea
              resize
              ref={skjema.refs.begrunnelseRef}
              label={sanityTekst(
                tekster?.korrigeringsskjema?.begrunnelseLabel,
                "korriger.korrigeringsskjema.begrunnelseLabel",
              )}
              name="begrunnelse"
              size="small"
              value={skjema.state.begrunnelse}
              onChange={(e) => skjema.handlers.handleBegrunnelseChange(e.target.value)}
              onBlur={skjema.handlers.handleBegrunnelseBlur}
              error={
                skjema.state.visValideringsfeil.begrunnelse
                  ? sanityTekst(
                      tekster?.korrigeringsskjema?.begrunnelseFeilmelding,
                      "korriger.korrigeringsskjema.begrunnelseFeilmelding",
                    )
                  : undefined
              }
              className={styles.begrunnelse}
            />
          </div>
          <div>
            <Valideringsfeil skjema={skjema} />
          </div>
          <div className={styles.knapper}>
            <Button
              type="button"
              variant="secondary"
              onClick={skjema.handlers.handleAvbryt}
              size="small"
              disabled={fetcher.state === "submitting"}
            >
              {sanityTekst(tekster?.knapper?.avbryt, "korriger.knapper.avbryt")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="small"
              loading={fetcher.state === "submitting"}
            >
              {sanityTekst(tekster?.knapper?.fullfoer, "korriger.knapper.fullfoer")}
            </Button>
          </div>
        </div>
        <BekreftModal
          open={skjema.state.modalOpen}
          onClose={() => skjema.handlers.setModalOpen(false)}
          type={skjema.state.modalType}
          tittel={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytKorrigering?.overskrift,
                  "bekreftModal.avbrytKorrigering.overskrift",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerKorrigering?.overskrift,
                  "bekreftModal.fullfoerKorrigering.overskrift",
                )
          }
          tekst={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytKorrigering?.innhold,
                  "bekreftModal.avbrytKorrigering.innhold",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerKorrigering?.innhold,
                  "bekreftModal.fullfoerKorrigering.innhold",
                )
          }
          bekreftTekst={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytKorrigering?.bekreftKnapp,
                  "bekreftModal.avbrytKorrigering.bekreftKnapp",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerKorrigering?.bekreftKnapp,
                  "bekreftModal.fullfoerKorrigering.bekreftKnapp",
                )
          }
          avbrytTekst={
            skjema.state.modalType === MODAL_ACTION_TYPE.AVBRYT
              ? sanityTekst(
                  bekreftModalTekster?.avbrytKorrigering?.avbrytKnapp,
                  "bekreftModal.avbrytKorrigering.avbrytKnapp",
                )
              : sanityTekst(
                  bekreftModalTekster?.fullfoerKorrigering?.avbrytKnapp,
                  "bekreftModal.fullfoerKorrigering.avbrytKnapp",
                )
          }
          onBekreft={skjema.handlers.handleBekreft}
        />
      </fetcher.Form>
    </div>
  );
}
