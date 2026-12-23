from types import SimpleNamespace

import httpx
import openai
import pydantic
import pytest

from app import config, translator
from app.translator import (
    PosMeanings,
    Translation,
    TranslationUnavailable,
    TopicOnly,
    enabled,
    format_parts,
    suggest_topic,
    translate,
)


class FakeClient:
    def __init__(self, result=None, exc=None):
        self.calls = []
        self._result = result
        self._exc = exc
        self.chat = SimpleNamespace(completions=SimpleNamespace(parse=self._parse))

    def _parse(self, **kw):
        self.calls.append(kw)
        if self._exc:
            raise self._exc
        return self._result


def _tr(**over):
    data = dict(
        is_english=True,
        lemma="run",
        parts=[PosMeanings(pos="дієслово", meanings=["бігти"])],
        main="бігти",
        topic="Рух",
    )
    data.update(over)
    return Translation(**data)


def _use(monkeypatch, client):
    monkeypatch.setattr(config, "LLM_API_KEY", "test-key")
    monkeypatch.setattr(config, "LLM_FALLBACKS", [])
    monkeypatch.setattr(translator, "_client", lambda provider: client)
    translator._cooldown_until.clear()
    return client


def _ok(parsed, refusal=None):
    message = SimpleNamespace(parsed=parsed, refusal=refusal)
    return SimpleNamespace(choices=[SimpleNamespace(message=message)])


REFUSAL = _ok(None, refusal="refusal")


def test_format_parts():
    parts = [
        PosMeanings(pos="дієслово", meanings=["бігти", "керувати"]),
        PosMeanings(pos="іменник", meanings=["біг"]),
    ]
    assert format_parts(parts) == "дієслово: бігти, керувати\nіменник: біг"


def test_translate_truncates(monkeypatch):
    parts = [PosMeanings(pos=f"p{i}", meanings=[f"m{j}" for j in range(7)]) for i in range(4)]
    _use(monkeypatch, FakeClient(_ok(_tr(parts=parts))))
    t = translate("run", [])
    assert len(t.parts) == 3 and all(len(p.meanings) <= 5 for p in t.parts)


def test_topic_matches_existing_case_insensitive(monkeypatch):
    _use(monkeypatch, FakeClient(_ok(_tr(topic="робота"))))
    assert translate("hire", ["Робота", "Їжа"]).topic == "Робота"


def test_translate_passes_model_and_topics(monkeypatch):
    c = _use(monkeypatch, FakeClient(_ok(_tr())))
    translate("hire", ["Хобі вдома"])
    kw = c.calls[0]
    assert kw["model"] == config.LLM_MODEL
    assert kw["response_format"] is Translation
    system, user = kw["messages"]
    assert system["role"] == "system" and "Хобі вдома" not in system["content"]
    assert "Хобі вдома" in user["content"]


def test_api_error_becomes_unavailable(monkeypatch):
    err = openai.APIConnectionError(request=httpx.Request("POST", "https://x"))
    _use(monkeypatch, FakeClient(exc=err))
    with pytest.raises(TranslationUnavailable):
        translate("run", [])


def test_refusal_becomes_unavailable(monkeypatch):
    _use(monkeypatch, FakeClient(REFUSAL))
    with pytest.raises(TranslationUnavailable):
        translate("run", [])


def test_disabled_without_key(monkeypatch):
    monkeypatch.setattr(config, "LLM_API_KEY", "")
    assert enabled() is False
    with pytest.raises(TranslationUnavailable):
        translate("run", [])


def test_suggest_topic(monkeypatch):
    c = _use(monkeypatch, FakeClient(_ok(TopicOnly(topic="їжа"))))
    assert suggest_topic("bread", "хліб", ["Їжа"]) == "Їжа"
    assert c.calls[0]["response_format"] is TopicOnly


def test_suggest_topic_error(monkeypatch):
    _use(monkeypatch, FakeClient(REFUSAL))
    with pytest.raises(TranslationUnavailable):
        suggest_topic("bread", "хліб", [])


def test_invalid_structured_output_becomes_unavailable(monkeypatch):
    try:
        Translation.model_validate({})
    except pydantic.ValidationError as e:
        err = e
    _use(monkeypatch, FakeClient(exc=err))
    with pytest.raises(TranslationUnavailable):
        translate("run", [])
    with pytest.raises(TranslationUnavailable):
        suggest_topic("run", "бігти", [])


def test_topic_slash_replaced_and_capped(monkeypatch):
    _use(monkeypatch, FakeClient(result=_ok(_tr(topic="Їжа/напої  ", lemma="x" * 150))))
    t = translate("x", [])
    assert t.topic == "Їжа і напої" and len(t.lemma) == 100
    _use(monkeypatch, FakeClient(result=_ok(TopicOnly(topic="Т" * 80))))
    assert len(suggest_topic("w", "т", [])) == 40
    _use(monkeypatch, FakeClient(result=_ok(TopicOnly(topic="А/Б"))))
    assert suggest_topic("w", "т", []) == "А і Б"
    assert "/" in translator.TOPIC_RULES  # rule is mentioned in the prompt


def test_parse_failure_is_logged(monkeypatch, caplog):
    _use(monkeypatch, FakeClient(exc=ValueError("boom")))
    with caplog.at_level("WARNING", logger="app.translator"), pytest.raises(TranslationUnavailable):
        translate("x", [])
    assert "ValueError" in caplog.text and "boom" in caplog.text and "test-key" not in caplog.text
    caplog.clear()
    _use(monkeypatch, FakeClient(result=REFUSAL))
    with caplog.at_level("WARNING", logger="app.translator"), pytest.raises(TranslationUnavailable):
        translate("x", [])
    assert "refusal" in caplog.text


def test_reasoning_effort_passed_only_when_set(monkeypatch):
    c = _use(monkeypatch, FakeClient(_ok(_tr())))
    monkeypatch.setattr(config, "LLM_REASONING_EFFORT", "")
    translate("run", [])
    assert "reasoning_effort" not in c.calls[-1]
    monkeypatch.setattr(config, "LLM_REASONING_EFFORT", "low")
    translate("run", [])
    assert c.calls[-1]["reasoning_effort"] == "low"


def _rate_limited(retry_after=None):
    headers = {"retry-after": str(retry_after)} if retry_after else {}
    resp = httpx.Response(429, headers=headers, request=httpx.Request("POST", "https://x"))
    return openai.RateLimitError("limit", response=resp, body=None)


def _chain(monkeypatch, clients_by_model, fallbacks):
    monkeypatch.setattr(config, "LLM_API_KEY", "main-key")
    monkeypatch.setattr(config, "LLM_BASE_URL", "https://main/v1")
    monkeypatch.setattr(config, "LLM_MODEL", "main-model")
    monkeypatch.setattr(config, "LLM_REASONING_EFFORT", "low")
    monkeypatch.setattr(config, "LLM_FALLBACKS", fallbacks)
    seen = []

    def client_for(provider):
        seen.append(provider)
        return clients_by_model[provider.model]

    monkeypatch.setattr(translator, "_client", client_for)
    translator._cooldown_until.clear()
    return seen


def test_falls_back_when_main_is_rate_limited(monkeypatch):
    main = FakeClient(exc=_rate_limited())
    backup = FakeClient(_ok(_tr(lemma="walk")))
    seen = _chain(monkeypatch, {"main-model": main, "backup": backup},
                  [{"model": "backup", "api_key": "", "base_url": "", "reasoning_effort": ""}])
    assert translate("walk", []).lemma == "walk"
    assert backup.calls[0]["model"] == "backup"
    assert "reasoning_effort" not in backup.calls[0]
    # a backup without its own key / base URL reuses the main one
    assert (seen[1].api_key, seen[1].base_url) == ("main-key", "https://main/v1")


def test_rate_limited_provider_is_skipped_until_cooldown_ends(monkeypatch):
    main = FakeClient(exc=_rate_limited(retry_after=30))
    backup = FakeClient(_ok(_tr()))
    _chain(monkeypatch, {"main-model": main, "backup": backup},
           [{"model": "backup", "api_key": "k2", "base_url": "https://b/v1", "reasoning_effort": ""}])
    translate("run", [])
    translate("run", [])
    assert len(main.calls) == 1 and len(backup.calls) == 2


def test_all_providers_failing_is_unavailable(monkeypatch):
    err = openai.APIConnectionError(request=httpx.Request("POST", "https://x"))
    _chain(monkeypatch, {"main-model": FakeClient(exc=err), "backup": FakeClient(exc=err)},
           [{"model": "backup", "api_key": "", "base_url": "", "reasoning_effort": ""}])
    with pytest.raises(TranslationUnavailable):
        translate("run", [])


def test_bad_output_from_main_tries_backup(monkeypatch):
    backup = FakeClient(_ok(_tr()))
    _chain(monkeypatch, {"main-model": FakeClient(REFUSAL), "backup": backup},
           [{"model": "backup", "api_key": "", "base_url": "", "reasoning_effort": ""}])
    assert translate("run", []).lemma == "run"


def test_translate_returns_definition(monkeypatch):
    _use(monkeypatch, FakeClient(_ok(_tr(definition="  to move fast on foot  "))))
    assert translate("run", []).definition == "to move fast on foot"


def test_define(monkeypatch):
    c = _use(monkeypatch, FakeClient(_ok(translator.DefinitionOnly(definition="to move fast"))))
    assert translator.define("run", "бігти") == "to move fast"
    assert "бігти" in c.calls[0]["messages"][1]["content"]


def test_define_empty_is_unavailable(monkeypatch):
    _use(monkeypatch, FakeClient(_ok(translator.DefinitionOnly(definition=" "))))
    with pytest.raises(TranslationUnavailable):
        translator.define("run", "бігти")


def test_part_of_speech_names_are_normalized():
    from app.translator import normalize_pos

    assert normalize_pos("фразовий дієслово") == "фразове дієслово"
    assert normalize_pos(" Фразовий  дієслово ") == "фразове дієслово"
    assert normalize_pos("Phrasal verb") == "фразове дієслово"
    assert normalize_pos("дієслово") == "дієслово"


def test_definitions_are_tidied_to_dictionary_style():
    from app.translator import tidy_definition

    assert tidy_definition(" To keep something going. ") == "to keep something going"
    assert tidy_definition("a strap for a dog") == "a strap for a dog"
    assert tidy_definition("TV show that is popular.") == "TV show that is popular"


def test_translate_returns_example_and_transcription(monkeypatch):
    _use(monkeypatch, FakeClient(_ok(_tr(
        transcription="rʌn", example="  I run every morning. ", example_translation=" Я бігаю щоранку. "))))
    t = translate("run", [])
    assert (t.transcription, t.example, t.example_translation) == (
        "/rʌn/", "I run every morning.", "Я бігаю щоранку.")


@pytest.mark.parametrize("raw, tidy", [
    ("/rʌn/", "/rʌn/"), ("[rʌn]", "/rʌn/"), (" rʌn ", "/rʌn/"), ("/ˈskedʒuːl/, /ˈʃedjuːl/", "/ˈskedʒuːl/"),
    ("", ""), ("//", ""), ("/ран/", ""), ("x" * 200, ""),
])
def test_transcription_is_one_ipa_in_slashes(raw, tidy):
    assert translator.tidy_transcription(raw) == tidy


@pytest.mark.parametrize("example, translation, kept", [
    ("Я бігаю щоранку.", "I run.", ("", "")),  # languages mixed up
    ("", "Я бігаю.", ("", "")),
    ("I run.", "I run.", ("I run.", "")),  # not translated
    ("I run. " * 60, "Я бігаю.", ("", "")),
])
def test_unusable_examples_are_dropped(example, translation, kept):
    assert translator.tidy_example(example, translation) == kept


def test_part_of_speech_is_the_one_of_the_main_meaning():
    parts = [PosMeanings(pos="іменник", meanings=["біг"]), PosMeanings(pos="дієслово", meanings=["Бігти", "керувати"])]
    assert translator.main_pos(parts, "бігти, керувати") == "дієслово"
    assert translator.main_pos(parts, "щось інше") == "іменник"
    assert translator.main_pos([], "бігти") == ""
