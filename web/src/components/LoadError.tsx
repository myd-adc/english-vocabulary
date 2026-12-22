import { Button } from "./Button";
import { Centered } from "./Centered";
import { ErrorMsg } from "./ErrorMsg";

/** Data did not load: says so (never "empty") and offers another try. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Centered role="alert">
      <ErrorMsg offlineAware>Не вдалося завантажити слова.</ErrorMsg>
      <Button variant="secondary" onClick={onRetry}>
        Спробувати ще раз
      </Button>
    </Centered>
  );
}
