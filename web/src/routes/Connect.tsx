import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { ApiError } from "../api/client";
import { connectClaude, getConnectDetails } from "../api/endpoints";
import { useMe } from "../api/hooks";
import { signOut } from "../lib/auth";
import { Button } from "../components/Button";
import { LinkButton } from "../components/LinkButton";
import { AuthFrame } from "./Auth";
import styles from "./Auth.module.css";

const EXPIRED = "Запит застарів. Почніть підключення в Claude знову.";
const CLAUDE_HOSTS = ["claude.ai", "claude.com"];

/** The server only accepts Claude and localhost; never navigate to anything that is not a web address. */
const isWebAddress = (url: string) => /^https?:\/\//i.test(url);

/** Claude's connector sends people here to approve access to their own dictionary. */
export function Connect() {
  const [params] = useSearchParams();
  const requestId = params.get("request") ?? "";
  const email = useMe().data?.email ?? "";
  const details = useQuery({
    queryKey: ["connect", requestId],
    queryFn: () => getConnectDetails(requestId),
    enabled: Boolean(requestId),
    staleTime: Infinity,
    gcTime: 0,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function allow() {
    setError("");
    setBusy(true);
    try {
      const { redirect_url } = await connectClaude(requestId);
      if (!isWebAddress(redirect_url)) throw new Error("Unexpected redirect address");
      window.location.assign(redirect_url); // back to Claude with the authorization code
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof ApiError && err.status === 404
          ? EXPIRED
          : "Не вдалося підключити. Спробуйте ще раз.",
      );
    }
  }

  if (!requestId) {
    return (
      <AuthFrame title="Підключення Claude" lead="Це посилання неповне. Почніть підключення в Claude знову." >
        <></>
      </AuthFrame>
    );
  }

  if (details.isError) {
    const expired = details.error instanceof ApiError && details.error.status === 404;
    return (
      <AuthFrame title="Підключення Claude" lead={expired ? EXPIRED : "Не вдалося перевірити, хто просить доступ."}>
        {expired ? <></> : <Button onClick={() => void details.refetch()}>Спробувати ще раз</Button>}
      </AuthFrame>
    );
  }

  const asking = details.data;
  const fromClaude = !asking || CLAUDE_HOSTS.includes(asking.redirect_host);
  const who = fromClaude ? "Claude" : "Програма на цьому комп'ютері";

  return (
    <AuthFrame
      title={fromClaude ? "Підключити Claude" : "Підключити програму"}
      lead={`${who} зможе читати, додавати, змінювати й видаляти слова у вашому словнику. Ви увійшли як ${email}.`}
    >
      {asking && (
        <p className={styles.gloss}>
          Доступ отримає: <strong>{asking.redirect_host}</strong>
          {!fromClaude && asking.client_name && ` (називає себе «${asking.client_name.slice(0, 60)}»)`}. Дозволяйте,
          лише якщо ви самі щойно почали підключення.
        </p>
      )}
      <Button onClick={() => void allow()} disabled={busy || !asking} busy={busy}>
        Дозволити
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.aside}>
        <LinkButton onClick={() => void signOut()}>Це не я: вийти</LinkButton>
      </div>
    </AuthFrame>
  );
}
