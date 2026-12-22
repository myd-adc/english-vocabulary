"""Finding words by their Ukrainian meaning: in the dictionary, and new English ones."""
import pytest

from app import translator, vocab
from app.translator import EnglishOption, EnglishOptions, TranslationUnavailable
from conftest import ALICE

U = ALICE["id"]


def found(q):
    return [w["word"] for w in vocab.list_words(U, search=q)["words"]]


def test_search_covers_the_main_translation():
    vocab.add_word(U, {"word": "a blessing in disguise", "translation": "ідіома: нещастя допомогло",
                       "main_translation": "нема лиха без добра"})
    assert found("нема лиха") == ["a blessing in disguise"]


@pytest.mark.parametrize("typed", ["здоров'я", "здоров’я", "здоровʼя"])
def test_search_treats_every_apostrophe_the_same(typed):
    vocab.add_word(U, {"word": "health", "translation": "іменник: здоров'я"})
    vocab.add_word(U, {"word": "wellness", "translation": "іменник: здоровʼя"})
    assert sorted(found(typed)) == ["health", "wellness"]


def _answer(monkeypatch, *options):
    seen = {}

    def parse(system, user, output_format):
        seen["user"] = user
        return EnglishOptions(options=[EnglishOption(word=w, note=n) for w, n in options])

    monkeypatch.setattr(translator, "_parse", parse)
    return seen


def test_options_are_cleaned_and_capped(monkeypatch):
    seen = _answer(monkeypatch, (" lock ", "Механізм, що замикає двері."), ("Lock", "ще раз"), ("", "порожнє"),
                   ("замок", "не англійською"), ("castle", "укріплена будівля"), ("a", ""), ("b", ""), ("c", ""))
    options = translator.english_options("замок")
    assert "замок" in seen["user"]
    assert [o.word for o in options] == ["lock", "castle", "a", "b"]
    assert options[0].note == "механізм, що замикає двері"


def test_endpoint_returns_options(client, headers, monkeypatch):
    _answer(monkeypatch, ("turtle", "морська"), ("tortoise", "сухопутна"))
    r = client.post("/api/vocabulary/english", json={"text": " черепаха "}, headers=headers)
    assert r.status_code == 200
    assert r.json() == [{"word": "turtle", "note": "морська"}, {"word": "tortoise", "note": "сухопутна"}]


def test_endpoint_rejects_blank_and_very_long_text(client, headers):
    assert client.post("/api/vocabulary/english", json={"text": "  "}, headers=headers).status_code == 422
    assert client.post("/api/vocabulary/english", json={"text": "я" * 101}, headers=headers).status_code == 422


def test_endpoint_says_when_the_translator_is_down(client, headers, monkeypatch):
    def down(*args):
        raise TranslationUnavailable("down")

    monkeypatch.setattr(translator, "_parse", down)
    assert client.post("/api/vocabulary/english", json={"text": "черепаха"}, headers=headers).status_code == 503


def test_endpoint_needs_sign_in(client):
    assert client.post("/api/vocabulary/english", json={"text": "кіт"}).status_code == 401
