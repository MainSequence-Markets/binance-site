"""Local Binance routers and SDK identity with synthetic Markets, identity and venue data."""

import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
FAMILY = sys.argv[1]
PORT = {"spot": 18621, "usdm": 18622}[FAMILY]
ACCOUNT = f"00000000-0000-4000-8000-0000000{PORT}"
REQUEST = "demo-request"
TIME = "2026-03-04T10:00:00Z"


class Identity(BaseHTTPRequestHandler):
    def do_GET(self):
        if (
            self.path != "/api/v1/users/me/"
            or self.headers.get("Authorization") != "Bearer site-fixture"
        ):
            self.send_error(401)
            return
        data = json.dumps({"uid": USER, "username": "fixture"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass


def serve():
    import uvicorn
    from binance_connectors.api.app.main import redacted_validation_error
    from binance_connectors.api.app.routers import account_key_requests as requests
    from binance_connectors.api.app.routers import (
        accounts,
        holdings,
        project_state,
    )
    from fastapi import FastAPI
    from fastapi.exceptions import RequestValidationError
    from fastapi.middleware.cors import CORSMiddleware
    from mainsequence.server.fastapi import install_request_identity
    from ms_markets_connectors.fastapi.resources import collection_response

    state = {}
    pending = {
        "uid": REQUEST,
        "action": "register",
        "account_name": "Demo spot",
        "account_uid": None,
        "environment": "paper",
        "status": "pending",
        "created_at": TIME,
        "expires_at": "2099-01-01T00:00:00Z",
        "completed_at": None,
    }

    def configuration(*, request_user_uid):
        assert request_user_uid == USER
        result = project_state.ProjectConfigurationResponse(
            migrated_market_data_profiles=[], request_user_uid=USER
        )
        assert result.account_family == FAMILY
        return result

    def request_list(uid):
        assert uid == USER and FAMILY == "spot"
        return {"items": [pending] if pending["status"] == "pending" else []}

    def request_get(uid, *, requester_uid):
        assert uid == REQUEST and requester_uid == USER and FAMILY == "spot"
        return pending

    def review(request):
        assert request.environment == "paper"
        assert request.credentials.api_key.get_secret_value() == "public-" + FAMILY
        assert request.credentials.secret_key.get_secret_value() == "private-" + FAMILY
        assert request.key_request_uid == (REQUEST if FAMILY == "spot" else None)
        return {
            "account_unique_identifier": FAMILY,
            "is_paper": True,
            "status": "active",
            "account_number": FAMILY,
            "credential_source": "managed",
            "cash": "50",
            "equity": "51",
            "would_write_holdings": 1,
            "unresolved_symbols": [],
            "binance_asset_ids_to_register": ["BTC"],
        }

    def create(request, *, actor_user_uid, owner):
        assert actor_user_uid == owner.user_uid == USER and not state
        review(request)
        pending["status"] = "completed"
        state.update(
            uid=ACCOUNT,
            account_uid=ACCOUNT,
            account_name=request.account_name,
            unique_identifier=FAMILY,
            account_is_active=True,
            is_paper=True,
            credential_source="managed",
            credentials_stored=True,
            credentials_removed=False,
            equity="51",
            cash="50",
            currency="USDT",
        )
        return state

    def require_access(uid, owner):
        assert uid == ACCOUNT and owner.user_uid == USER and state

    def update(uid, request, *, actor_user_uid):
        assert actor_user_uid == USER and uid == ACCOUNT
        if request.credentials:
            assert request.credentials.api_key.get_secret_value() == "new-key"
            assert request.credentials.secret_key.get_secret_value() == "new-secret"
            state.update(credentials_stored=True, credentials_removed=False)
        if request.account_name is not None:
            state["account_name"] = request.account_name
        if request.account_is_active is not None:
            state["account_is_active"] = request.account_is_active
        return state

    def remove(uid, *, owner):
        require_access(uid, owner)
        state.update(credentials_stored=False, credentials_removed=True)
        return {"account_uid": uid, "keys_removed": True}

    def deletion(uid, *, owner):
        require_access(uid, owner)
        blocked = state["credentials_stored"]
        return {
            "account_uid": uid,
            "allowed": not blocked,
            "blockers": ["Fixture blocker"] if blocked else [],
            "warnings": [],
            "portfolio_count": 1,
            "signal_definition_count": 0,
            "bars_feed_count": 0,
            "ended_portfolio_count": 0,
        }

    def delete(uid, *, owner):
        assert deletion(uid, owner=owner)["allowed"]
        state.clear()
        return {
            "account_uid": uid,
            "deleted": True,
            "ended_portfolio_count": 1,
            "deleted_portfolio_uids": [],
            "kept_portfolio_uids": ["retired"],
            "deleted_signal_uids": [],
            "kept_signal_uids": [],
        }

    def sync(uid, *, owner, registration):
        require_access(uid, owner)
        assert registration["account_is_active"] and registration["credentials_stored"]
        state["snapshot_time"] = TIME
        return accounts.AccountSyncOperationResponse.model_validate(
            {
                "action": "account_sync",
                "operation_uid": "11111111-1111-4111-8111-111111111111",
                "request": {"account_uid": uid},
                "status": "succeeded",
                "current_step": None,
                "created_at": TIME,
                "updated_at": TIME,
                "started_at": TIME,
                "completed_at": TIME,
                "steps": [
                    {"key": "capture", "label": "Capture", "status": "succeeded"}
                ],
                "result": {
                    "account_uid": uid,
                    "time_index": TIME,
                    "holdings_set_uid": ACCOUNT,
                    "holdings_rows": int(FAMILY == "usdm"),
                },
            }
        )

    def page(items, *, limit, offset, **_):
        return collection_response(
            items=items, total=len(items), limit=limit, offset=offset
        )

    def positions(uid, *, latest_only=False, **filters):
        assert uid == ACCOUNT
        rows = [
            {
                "account_uid": uid,
                "asset_identifier": "BTCUSDT" if FAMILY == "usdm" else "ETH",
                "direction": -1 if FAMILY == "usdm" else 1,
                "quantity": 2,
                "time_index": TIME,
                "holdings_set_uid": ACCOUNT,
                "extra_details": {},
            }
        ]
        flat = latest_only and FAMILY == "spot" and state.get("snapshot_time")
        return page([] if flat else rows, **filters)

    def registrations(uids, owner):
        assert list(uids) == [ACCOUNT]
        require_access(ACCOUNT, owner)
        return {ACCOUNT: state}

    def check_owners(uids, owner):
        registrations(uids, owner)
        return []

    def capture(uid, *, registration):
        assert uid == ACCOUNT and registration["credentials_stored"]
        return {"account_uid": uid, "allowed": True, "warnings": []}

    accounts.accessible_account_registrations = registrations
    accounts.require_accounts_owned_by = check_owners
    accounts.remove_keys_of_accounts = lambda uids, *, owner: [
        remove(uid, owner=owner) for uid in uids
    ]
    accounts.preflight_holdings = accounts.capture_holdings = capture
    project_state.get_project_configuration = configuration
    requests.list_own_pending_key_requests = request_list
    requests.own_key_request = request_get
    accounts.list_accounts = lambda **filters: page([state] if state else [], **filters)
    accounts.preflight_account_registration = review
    accounts.create_account_registration = create
    accounts.require_account_access = require_access
    accounts.get_account = accounts.get_account_registration = lambda uid: (
        state if uid == ACCOUNT else None
    )
    accounts.sync_account = sync
    accounts.update_account = update
    accounts.remove_keys = remove
    accounts.preflight_delete = deletion
    accounts.delete_account = delete
    accounts.log_account_action = lambda *args, **kwargs: None
    holdings.list_holdings = positions
    app = FastAPI()
    for module in (project_state, requests, accounts, holdings):
        app.include_router(module.router)
    app.add_exception_handler(RequestValidationError, redacted_validation_error)
    install_request_identity(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:4673"],
        allow_headers=["*"],
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
    )
    uvicorn.run(app, host="127.0.0.1", port=PORT, access_log=False, lifespan="off")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), Identity) as identity:
        os.environ["MAINSEQUENCE_ENDPOINT"] = f"http://127.0.0.1:{identity.server_port}"
        os.environ["BINANCE_CONNECTORS_ACCOUNT_FAMILY"] = FAMILY
        os.environ["NO_PROXY"] = os.environ["no_proxy"] = "127.0.0.1"
        threading.Thread(target=identity.serve_forever, daemon=True).start()
        try:
            serve()
        finally:
            identity.shutdown()
