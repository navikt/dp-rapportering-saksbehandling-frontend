import { expect, test } from "vitest";

import { mockPersons } from "~/mocks/data/mock-persons";
import { ARBEIDSSOKERSTATUS_AARSAK, INNSENDT_TIL } from "~/utils/constants";
import { getEnv } from "~/utils/env.utils";
import { rapporteringsperiodeSchema } from "~/utils/meldekort.schema";

test("fetches user data", async () => {
  const response = await fetch(
    `${getEnv("DP_MELDEKORT_URL")}/sb/person/${mockPersons[0].id}/meldekort`,
  );
  expect(response.status).toBe(200);
});

test("demo-brukeren får alle arbeidssøkersvar og årsaker gjennom mock-API-et", async () => {
  const response = await fetch(`${getEnv("DP_MELDEKORT_URL")}/sb/person/2277733/meldekort`);
  expect(response.status).toBe(200);

  const perioder = rapporteringsperiodeSchema.array().parse(await response.json());

  expect(perioder).toHaveLength(8);
  expect(perioder.map((periode) => periode.innsendtTil)).toEqual(
    expect.arrayContaining([INNSENDT_TIL.Arena, INNSENDT_TIL.Dagpenger]),
  );
  expect(perioder.map((periode) => periode.sporsmalOmRegistrertArbeidssoker)).toEqual(
    expect.arrayContaining([
      { svarFraBruker: true, arsakBrukerHarIkkeSvart: null },
      { svarFraBruker: false, arsakBrukerHarIkkeSvart: null },
      { svarFraBruker: null, arsakBrukerHarIkkeSvart: null },
      ...Object.values(ARBEIDSSOKERSTATUS_AARSAK).map((arsakBrukerHarIkkeSvart) => ({
        svarFraBruker: null,
        arsakBrukerHarIkkeSvart,
      })),
    ]),
  );
});
