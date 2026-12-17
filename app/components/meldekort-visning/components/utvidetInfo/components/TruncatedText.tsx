import { Link } from "@navikt/ds-react";
import { useLayoutEffect, useRef, useState } from "react";

import { sanityTekst } from "~/sanity/utils";

import styles from "../utvidetInfo.module.css";

const MAX_LINES = 4;

export const TruncatedText = ({
  text,
  visMer,
  visMindre,
}: {
  text: string;
  visMer?: string;
  visMindre?: string;
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showButton, setShowButton] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (textRef.current) {
      // Sjekk om teksten er kuttet av ved å sammenligne scrollHeight med clientHeight
      const isClamped = textRef.current.scrollHeight > textRef.current.clientHeight;
      setShowButton(isClamped);
    }
  }, [text]);

  return (
    <>
      <span
        ref={textRef}
        aria-live="polite"
        className={isExpanded ? "" : styles.truncatedText}
        style={
          !isExpanded
            ? {
                display: "-webkit-box",
                WebkitLineClamp: MAX_LINES,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }
            : undefined
        }
      >
        {text}
      </span>
      {showButton && (
        <>
          {" "}
          <Link
            as="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={styles.visMerLink}
            aria-expanded={isExpanded}
          >
            {isExpanded
              ? sanityTekst(visMindre, "hovedside.utvidetVisning.infoLabels.begrunnelse.visMindre")
              : sanityTekst(visMer, "hovedside.utvidetVisning.infoLabels.begrunnelse.visMer")}
          </Link>
        </>
      )}
    </>
  );
};
