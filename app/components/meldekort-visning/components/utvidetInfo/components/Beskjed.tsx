import { ExclamationmarkTriangleIcon, InformationSquareIcon } from "@navikt/aksel-icons";
import { InfoCard } from "@navikt/ds-react";
import type { ReactNode } from "react";

export const Beskjed = ({
  children,
  color = "info",
}: {
  children: ReactNode;
  color?: "info" | "warning";
}) => {
  const Icon = color === "warning" ? ExclamationmarkTriangleIcon : InformationSquareIcon;

  return (
    <InfoCard data-color={color} size="small" role="note">
      <InfoCard.Message icon={<Icon aria-hidden />}>{children}</InfoCard.Message>
    </InfoCard>
  );
};
