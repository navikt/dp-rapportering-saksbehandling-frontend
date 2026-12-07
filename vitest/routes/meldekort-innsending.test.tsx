import { act, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { useLoaderData } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMeldekortSkjema } from "~/hooks/useMeldekortSkjema";
import { lagRapporteringsperiode, lagSaksbehandler } from "~/mocks/mock.utils";
import FyllUtPeriode from "~/routes/person.$personId.periode.$periodeId.fyll-ut";
import KorrigerPeriode from "~/routes/person.$personId.periode.$periodeId.korriger";
import { ARBEIDSSOKERSTATUS_AARSAK, MELDEKORT_TYPE } from "~/utils/constants";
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
    });
    render(korrigering ? <KorrigerPeriode /> : <FyllUtPeriode />);
  }

  it.each([true, false, null])(
    "sender skjemasvaret %s og beholder arsaken fra backend nar flagget er pa",
    (svarFraBruker) => {
      lastRute(false, true);
      if (svarFraBruker !== null) {
        act(() => hentSkjema().handlers.handleArbeidssokerChange(svarFraBruker));
      }

      expect(sendInn().sporsmalOmRegistrertArbeidssoker).toEqual({
        svarFraBruker,
        arsakBrukerHarIkkeSvart: ARBEIDSSOKERSTATUS_AARSAK.ETTERREGISTRERT_MELDEKORT,
      });
    },
  );

  it("sender null arsak nar backend ikke har sendt sporsmalet", () => {
    lastRute(false, true, { sporsmalOmRegistrertArbeidssoker: undefined });
    expect(sendInn().sporsmalOmRegistrertArbeidssoker).toEqual({
      svarFraBruker: null,
      arsakBrukerHarIkkeSvart: null,
    });
  });

  it.each([false, true])(
    "utelater nye felter nar flagget er av (korrigering=%s)",
    (korrigering) => {
      lastRute(korrigering, false);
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
