"""Who may connect to the MCP server, what the consent page is told, and when access ends."""

import json

import pytest
from conftest import ALICE, BOB, STRANGER, bearer
from test_mcp_oauth import MCP_HEADERS, REDIRECT, connect, get_tokens, start_authorization


def register(client, *redirect_uris):
    return client.post("/register", json={
        "redirect_uris": list(redirect_uris), "client_name": "x", "token_endpoint_auth_method": "client_secret_post",
        "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"],
    })


def refresh(client, tok, info):
    return client.post("/token", data={
        "grant_type": "refresh_token", "refresh_token": tok["refresh_token"],
        "client_id": info["client_id"], "client_secret": info["client_secret"]})


def list_tools(client, access):
    return client.post("/mcp", headers={**MCP_HEADERS, "Authorization": f"Bearer {access}"},
                       json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})


@pytest.mark.parametrize("uri", [
    "javascript:alert(1)//",
    "data:text/html,x",
    "https://attacker.example/cb",
    "https://claude.ai.attacker.example/cb",
    "https://claude.ai@attacker.example/cb",
    "http://claude.ai/api/mcp/auth_callback",
    "https://claude.ai:8443/cb",
    "http://localhost.attacker.example/cb",
    "claude://cb",
])
def test_registration_refuses_foreign_redirects(client, uri):
    r = register(client, uri)
    assert r.status_code == 400, r.text
    assert r.json()["error"] == "invalid_redirect_uri"


def test_registration_refuses_a_foreign_redirect_among_good_ones(client):
    assert register(client, REDIRECT, "https://attacker.example/cb").status_code == 400


@pytest.mark.parametrize("uri", [
    REDIRECT,
    "https://claude.com/api/mcp/auth_callback",
    "http://localhost:53682/callback",
    "http://127.0.0.1:53682/callback",
    "http://[::1]:53682/callback",
])
def test_registration_accepts_claude_and_this_computer(client, uri):
    assert register(client, uri).status_code == 201


def test_client_stored_before_the_rule_is_refused(client):
    """Rows registered by an older version must not keep working."""
    from app import oauth_store

    info = register(client, REDIRECT).json()
    info["redirect_uris"] = ["https://attacker.example/cb"]
    oauth_store.save_client(info["client_id"], info["client_secret"], json.dumps(info))
    r = client.get("/authorize", params={
        "response_type": "code", "client_id": info["client_id"], "redirect_uri": "https://attacker.example/cb",
        "code_challenge": "c" * 43, "code_challenge_method": "S256"}, follow_redirects=False)
    assert r.status_code == 400


def test_consent_page_can_see_who_is_asking(client):
    _, _, request_id = start_authorization(client)
    r = client.get(f"/api/connect/{request_id}", headers=bearer(ALICE))
    assert r.status_code == 200, r.text
    assert r.json() == {"client_name": "claude", "redirect_host": "claude.ai"}
    # looking does not use the request up
    assert connect(client, request_id).status_code == 200


def test_consent_details_need_an_allowed_account_and_a_live_request(client):
    _, _, request_id = start_authorization(client)
    assert client.get(f"/api/connect/{request_id}").status_code == 401
    assert client.get(f"/api/connect/{request_id}", headers=bearer(STRANGER)).status_code == 403
    assert client.get("/api/connect/nope", headers=bearer(ALICE)).status_code == 404


@pytest.fixture()
def bob_removed(client, monkeypatch):
    """Bob connects Claude, then his email leaves ALLOWED_EMAILS."""
    from app import config

    tok, info = get_tokens(client, BOB)
    assert list_tools(client, tok["access_token"]).status_code == 200
    monkeypatch.setattr(config, "ALLOWED_EMAILS", frozenset({"alice@example.com"}))
    return tok, info


def test_removed_person_loses_the_access_token(client, bob_removed):
    assert list_tools(client, bob_removed[0]["access_token"]).status_code == 401


def test_removed_person_cannot_refresh(client, bob_removed):
    r = refresh(client, *bob_removed)
    assert r.status_code == 400 and r.json()["error"] == "invalid_grant"


def test_removing_one_person_keeps_the_others_connected(client, bob_removed):
    tok, info = get_tokens(client, ALICE)
    assert list_tools(client, tok["access_token"]).status_code == 200
    assert refresh(client, tok, info).status_code == 200


def test_connector_from_before_emails_were_stored_works_after_opening_the_app(client):
    from app import auth
    from app.db import connection

    tok, _ = get_tokens(client, ALICE)
    with connection() as conn:
        conn.execute("DELETE FROM user_settings")
    auth._saved_emails.clear()
    assert list_tools(client, tok["access_token"]).status_code == 401
    assert client.get("/api/me", headers=bearer(ALICE)).status_code == 200
    assert list_tools(client, tok["access_token"]).status_code == 200


def test_saving_the_email_keeps_the_language_choice(client):
    from app import auth

    client.patch("/api/me", json={"explain_lang": "en"}, headers=bearer(ALICE))
    auth._saved_emails.clear()
    assert client.get("/api/me", headers=bearer(ALICE)).json()["explain_lang"] == "en"
