import { act, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { useLoaderData } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMeldekortSkjema } from "~/hooks/useMeldekortSkjema";
import { lagRapporteringsperiode, lagSaksbehandler } from "~/mocks/mock.utils";
import FyllUtPeriode from "~/routes/person.$personId.periode.$periodeId.fyll-ut";
import KorrigerPeriode from "~/routes/person.$personId.periode.$periodeId.korriger";
import { ARBEIDSSOKERSTATUS_AARSAK, MELDEKORT_TYPE, OPPRETTET_AV } from "~/utils/constants";
import type { IRapporteringsperiode } from "~/utils/types";

const submit = vi.hoisted(() => vi.fn());

vi.mock("react-router", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router")>();
  const Form = (props: ComponentProps<"form">) => <form {...props} />;
  return {
    ...original,
    useLoaderData: vi.fn(),
    useRouteLoaderData: () => undefined,
    useNavigate: () => vi.fn(),
    useFetcher: () => ({ state: "idle", submit, Form }),
  };
});

vi.mock("~/hooks/useMeldekortSkjema", async (importOriginal) => {
  const original = await importOriginal<typeof import("~/hooks/useMeldekortSkjema")>();
  return { useMeldekortSkjema: vi.fn(original.useMeldekortSkjema) };
});

vi.mock("~/hooks/useNavigationWarning", () => ({
  useNavigationWarning: () => ({ disableWarning: vi.fn() }),
}));

vi.mock("~/context/toast-context", () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

vi.mock("~/components/tabeller/aktivitets-tabell/AktivitetsTabell", () => ({
  AktivitetsTabell: () => null,
}));

vi.mock("~/components/tabeller/kalender/Kalender", () => ({
  Kalender: () => null,
}));

vi.mock("~/components/valideringsfeil/Valideringsfeil", () => ({
  default: () => null,
}));

vi.mock("~/modals/BekreftModal", () => ({ BekreftModal: () => null }));

vi.mock("~/sanity/utils", () => ({
  sanityTekst: (_tekst: unknown, key: string) => key,
}));

function hentSkjema() {
  const resultat = vi.mocked(useMeldekortSkjema).mock.results.at(-1);
  if (!resultat || resultat.type !== "return") {
    throw new Error("Skjemaet er ikke rendret");
  }
  return resultat.value;
}

function sendInn() {
  const options = vi.mocked(useMeldekortSkjema).mock.calls.at(-1)?.[0];
  if (!options) {
    throw new Error("Skjemaet er ikke rendret");
  }
  act(() => options.onSubmit({ meldedato: undefined, begrunnelse: "", dager: [] }));
  expect(submit).toHaveBeenCalledOnce();
  const { rapporteringsperiode } = submit.mock.calls[0][0];
  return JSON.parse(rapporteringsperiode);
}

describe("arbeidssokersporsmal ved innsending", () => {
  beforeEach(() => vi.clearAllMocks());

  function lastRute(
    korrigering: boolean,
    toggle: boolean,
    props: Partial<IRapporteringsperiode> = {},
  ) {
    vi.mocked(useLoaderData).mockReturnValue({
      periode: lagRapporteringsperiode({
        meldedato: "2026-01-19",
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: true,
          arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
        },
        ...props,
      }),
      saksbehandler: lagSaksbehandler(),
      personId: "person-id",
      skalJusteringVisningAvSpm5: toggle,
      fyllUtData: {
        infovarsler: {
          arenaVarsel: "arena",
          etterregistrertVarsel: "etterregistrert",
          meldekortHarAarsak: "generisk",
          dagpengerHarIkkeAnsvarForSporsmalOmArbeidssokerstatus: "spesifikk-dagpenger",
          arbeidssokerperiodenErIFortid: "spesifikk-fortid",
        },
      },
    });
    return render(korrigering ? <KorrigerPeriode /> : <FyllUtPeriode />);
  }

  it.each([true, false, null])(
    "sender skjemasvaret %s uten arsak nar flagget er pa",
    (svarFraBruker) => {
      lastRute(false, true, {
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: null,
          arsakBrukerHarIkkeSvart: null,
        },
      });
      if (svarFraBruker !== null) {
        act(() => hentSkjema().handlers.handleArbeidssokerChange(svarFraBruker));
      }

      expect(sendInn().sporsmalOmRegistrertArbeidssoker).toEqual({
        svarFraBruker,
        arsakBrukerHarIkkeSvart: null,
      });
    },
  );

  it.each(Object.values(ARBEIDSSOKERSTATUS_AARSAK))(
    "sender null svarFraBruker ved arsak %s nar flagget er pa",
    (arsakBrukerHarIkkeSvart) => {
      lastRute(false, true, {
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: true,
          arsakBrukerHarIkkeSvart,
        },
      });
      act(() => hentSkjema().handlers.handleArbeidssokerChange(true));

      const payload = sendInn();
      expect(payload.sporsmalOmRegistrertArbeidssoker).toEqual({
        svarFraBruker: null,
        arsakBrukerHarIkkeSvart,
      });
      expect(payload.registrertArbeidssoker).toBeNull();
    },
  );

  it("skjuler arbeidssokerfeltet ved ETTERREGISTRERT_MELDEKORT nar flagget er pa", () => {
    lastRute(false, true, {
      sporsmalOmRegistrertArbeidssoker: {
        svarFraBruker: null,
        arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
      },
    });

    expect(hentSkjema().state.showArbeidssokerField).toBe(false);
  });

  it.each([
    [
      ARBEIDSSOKERSTATUS_AARSAK.DAGPENGER_HAR_IKKE_ANSVAR_FOR_SPORSMAL_OM_ARBEIDSSOKERSTATUS,
      "fyllUt.infovarsler.dagpengerHarIkkeAnsvarForSporsmalOmArbeidssokerstatus",
    ],
    [
      ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID,
      "fyllUt.infovarsler.arbeidssokerperiodenErIFortid",
    ],
    [
      ARBEIDSSOKERSTATUS_AARSAK.UKJENT_AARSAK_MELDEKORTET_ER_MIGRERT_FRA_ARENA,
      "fyllUt.infovarsler.meldekortHarAarsak",
    ],
  ])(
    "viser deaktivert felt med varslingstekst for arsak %s nar flagget er pa",
    (arsakBrukerHarIkkeSvart, forventetTekstKey) => {
      const { container } = lastRute(false, true, {
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: null,
          arsakBrukerHarIkkeSvart,
        },
      });

      expect(container.textContent).toContain(forventetTekstKey);
      const radioer = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');
      expect(radioer.length).toBeGreaterThan(0);
      expect([...radioer].every((radio) => radio.disabled)).toBe(true);
      expect([...radioer].every((radio) => !radio.checked)).toBe(true);
    },
  );

  it("viser kun etterregistrert-varsel og skjult felt for etterregistrerte meldekort", () => {
    const { container } = lastRute(false, true, {
      type: MELDEKORT_TYPE.ETTERREGISTRERT,
      sporsmalOmRegistrertArbeidssoker: {
        svarFraBruker: null,
        arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
      },
    });

    expect(container.textContent).toContain("fyllUt.infovarsler.etterregistrertVarsel");
    expect(container.textContent).not.toContain("fyllUt.infovarsler.meldekortHarAarsak");
    expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(0);
  });

  it("sender null arsak nar backend ikke har sendt sporsmalet", () => {
    lastRute(false, true, { sporsmalOmRegistrertArbeidssoker: undefined });
    expect(sendInn().sporsmalOmRegistrertArbeidssoker).toEqual({
      svarFraBruker: null,
      arsakBrukerHarIkkeSvart: null,
    });
  });

  it.each([false, true])(
    "setter registrertArbeidssoker til null ved arsak bare nar toggle er pa (toggle=%s)",
    (toggle) => {
      lastRute(false, toggle, {
        type: MELDEKORT_TYPE.ORDINAERT,
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: true,
          arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ARBEIDSSOKERPERIODEN_ER_I_FORTID,
        },
      });
      act(() => hentSkjema().handlers.handleArbeidssokerChange(true));
      expect(sendInn().registrertArbeidssoker).toBe(toggle ? null : true);
    },
  );

  it.each([false, true])(
    "sender registrertArbeidssoker for etterregistrerte meldekort avhengig av toggle (toggle=%s)",
    (toggle) => {
      lastRute(false, toggle, {
        type: MELDEKORT_TYPE.ETTERREGISTRERT,
        sporsmalOmRegistrertArbeidssoker: undefined,
      });
      act(() => hentSkjema().handlers.handleArbeidssokerChange(true));
      const payload = sendInn();
      expect(payload.registrertArbeidssoker).toBe(toggle ? null : true);
      if (toggle) {
        expect(payload.sporsmalOmRegistrertArbeidssoker.svarFraBruker).toBeNull();
      }
    },
  );

  it.each([false, true])(
    "behandler Arena TilUtfylling likt Dagpenger nar toggle er pa (toggle=%s)",
    (toggle) => {
      lastRute(false, toggle, {
        opprettetAv: OPPRETTET_AV.Arena,
        sporsmalOmRegistrertArbeidssoker: {
          svarFraBruker: null,
          arsakBrukerHarIkkeSvart:
            ARBEIDSSOKERSTATUS_AARSAK.UKJENT_AARSAK_MELDEKORTET_ER_MIGRERT_FRA_ARENA,
        },
      });

      const skjema = hentSkjema();
      if (toggle) {
        expect(skjema.state.showArbeidssokerField).toBe(true);
        expect(skjema.state.erArbeidssokerFieldDeaktivert).toBe(true);
      } else {
        expect(skjema.state.showArbeidssokerField).toBe(false);
        expect(skjema.state.erArbeidssokerFieldDeaktivert).toBe(false);
      }
    },
  );

  it.each([false, true])(
    "utelater nye felter nar flagget er av (korrigering=%s)",
    (korrigering) => {
      lastRute(korrigering, false, { sporsmalOmRegistrertArbeidssoker: undefined });
      const payload = sendInn();
      expect(payload).not.toHaveProperty("sporsmalOmRegistrertArbeidssoker");
      if (!korrigering) {
        expect(payload.registrertArbeidssoker).toBe(false);
      }
    },
  );

  it("kopierer ikke svaret fra originalkortet ved korrigering", () => {
    lastRute(true, true);
    expect(sendInn().sporsmalOmRegistrertArbeidssoker).toEqual({
      svarFraBruker: null,
      arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
    });
  });

  it("sender null svar ogsa ved utfylling av et korrigert meldekort", () => {
    lastRute(false, true, { type: MELDEKORT_TYPE.KORRIGERT });
    act(() => hentSkjema().handlers.handleArbeidssokerChange(true));
    expect(sendInn().sporsmalOmRegistrertArbeidssoker.svarFraBruker).toBeNull();
  });
});
