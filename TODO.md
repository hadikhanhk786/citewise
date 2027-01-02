# TODO

## YouTube removal
- [x] python-service: ingest/summarize endpoints, services, tests, youtube-transcript-api
- [x] server: youtube/summarize/reindex routes, controller, service, schemas, YT_ error codes, chat mode (reindex was YouTube-only)
- [x] UI: pages, buttons, source-type options, API calls (src/) incl. dead reindex/summarize calls
- [x] README/docs/testing checklist mentions (fixtures/chat-queries.json and sample-notes.md still mention YouTube)
- [x] python-service: YT_* error codes, llm.py YouTube prompt text/branch
- [x] python-service leftovers: `YOUTUBE` mode in rag.py/schemas (and tests/test_rag.py); also fixed NOTES mode 422 and HYBRID returning only half the chunks
- [x] python-service: `VideoSummary` model removed (video_summaries table cleanup is in the Prisma item below)
- [ ] Owner: Prisma schema cleanup (youtube source type/enum, video summary columns) + migration

- [x] testing/fixtures: dropped YOUTUBE entries from chat-queries.json and sample-notes.md

## Bugs
- [x] removed leftover YouTube `timestampStart/End` citation fields and timestamp helpers (python schema + llm.py, fixture, server test data)
- [x] register made every invited user an ADMIN (bypassing ADMIN-only invites/library); now only the first account is ADMIN, others MEMBER (+ tests). Owner: existing invited accounts in the DB may still be ADMIN and need a manual role fix
- [x] audited src/ API paths against server routes: all match (checked 2026-12-05); removed dead commented-out health route lines in app.ts
- [x] chat send-message schema didn't validate `sourceIds` (now must be a list of UUIDs)
- [x] python-service/requirements.txt: `psycopg[binary]` and `sqlalchemy` pins relaxed to ranges so deps install on current Python
- [x] Server tests need DATABASE_URL, JWT_SECRET, PY_AI_BASE_URL env vars set (now documented in README)
- [x] lint: removed `any` in server analytics/auth/chat/sources services
- [x] lint: ChatPage default session derived instead of setState in effect
- [x] lint: root `npm run lint` passes (useToast/useAuth exports annotated)
- [x] lint: removed `any` and unused vars in app.ts, validate.ts, error-handler.ts; auth.ts namespace disabled (Express augmentation)
- [x] LoginPage: replaced `any` catch types (lint); api.ts now typed; axios.ts and audit.service.ts typed
- [x] removed unused vars in chat.service.ts and middleware/auth.ts (lint)
- [x] ChatPage toggleCitation used a ternary as a statement (lint no-unused-expressions)
- [x] mock-data audit log still mentioned youtube
- [x] UI copy still said videos/transcripts (search placeholder, mock data, insights comment)
- python tests can't be collected offline: need DATABASE_URL + OPENAI_API_KEY env vars and tiktoken downloads encodings at import (also sqlalchemy==2.0.28 pin breaks on newer Python typing)
- python tests using tiktoken need network to download encodings (fail offline)

- [x] upload filter rejected bad file types with code INTERNAL_SERVER_ERROR (now BAD_REQUEST); lint any removed there

- [x] README: documented optional env vars APP_URL, CORS_ORIGIN, LOG_LEVEL, JWT_EXPIRES_IN, GPU_TOKEN

- [x] Notes list showed every indexed note as an error badge (API status READY vs UI 'synced'); mapped in api.ts. No regression test: no frontend test runner
- [x] python-service/.env.example: documented optional CHAT_PROVIDER, CHUNK_*, DEFAULT_TOP_K, SIMILARITY_THRESHOLD, MAX_SUMMARY_TOKENS, ALLOWED_ORIGINS, SEARXNG_URL

- [x] test: deleting a source from another workspace returns 404 and doesn't delete (sources.test.ts)
- [x] deleteSource now removes the source's chunks via python `DELETE /ingest/source/{workspaceId}/{sourceId}` (best effort)

- [x] auth: invites match email case-insensitively but accounts were stored/looked up case-sensitively ("Bob@x.com" could register but not log in as bob@x.com); now stored lowercased, login lowercases (falls back to typed email for old accounts) (+ tests)
- [x] GET /api/sources didn't include pdfDocument, so the Sources 'Pages' column was always '—'; now included (+ test)
- [x] header health badge showed 'Healthy' when the API was unreachable (no data) or the DB was down; now 'Down' / 'Degraded' from the API's overall status. No regression test: no frontend test runner
- [x] GET /api/chat/sessions/:id/messages still served history to users removed from the workspace; now 404 like sendMessage (+ test)
- [x] failed chat answers are stored with an `{error:true}` citation marker, which the UI showed as a bogus '1 citation' chip with no title; now filtered in api.ts. No regression test: no frontend test runner
- [x] dead buttons: Dashboard quick actions now open Sources/Chat; removed the top-bar Notifications bell (no notifications exist)
- [x] test: failed chat answers persist an assistant fallback with an `{error:true}` citation marker (chat.test.ts)

- [x] chat: whitespace-only messages (and session titles) passed validation and were sent to the LLM; now trimmed before the min-length check (+ test)
- [x] register: whitespace-only name passed validation; now trimmed first (+ test)
- [x] Sources: PDF/notes uploads over 5 MB are rejected in the browser with a clear toast instead of after the upload. No regression test: no frontend test runner

- [x] security: checkWorkspace trusted an `x-workspace-id` header while controllers used the body/query workspaceId, so a member of one workspace could act on another; header no longer read (+ test in chat.test.ts)

- [x] chat sendMessage now re-checks the user is still a member of the session's workspace (404 otherwise) (+ test)

## Features (keep simple)
- [x] Removed dead buttons (Connect Notion, chat Attach file, user-menu Settings); AdminPage 'Generate New Key' dead button removed too
- [x] Sources > Notes upload zone was a dead button; now uploads .md/.txt via /sources/notes/upload
- [x] **Owner request, do first:** Invite UI. Make the Admin page "Invite Member" button work:
  - server: `POST /api/auth/invites` `{ email, days? }`, signed-in **ADMIN only** (use middleware/rbac.ts),
    returns `{ link }` built with `createInvite()` from `server/src/lib/invite.ts` (same format as
    `server/src/scripts/invite.ts`; APP_URL env, default `https://hadikhanhk786.github.io/citewise`)
  - UI: modal with an email field and days (default 7) -> shows the link with a Copy button
  - tests: 403 for non-admin, 422 for bad email, link verifies with `inviteMatches()` for that email
  - no schema change; invites stay stateless (no list/revoke in this item)
  - [x] part 1: server endpoint + tests done
  - [x] part 2: Admin page modal (email + days, shows link with Copy button)
- [x] Admin page lists real members (GET /api/auth/users, ADMIN only; shows Joined date since last-active isn't tracked)
- [x] **Owner request, do first (after the invite UI):** Training library: the owner adds material from the UI
  (a link, a PDF, an HTML/Markdown/text file). It is indexed into the shared docs library right away (chat
  uses it in HYBRID/NOTES) and is exported for the Kaggle training-data notebook. ADMIN only. No new
  dependencies, no schema change: everything lives in `rag_chunks` under `settings.LIBRARY_WORKSPACE_ID`
  with `source_id = "lib:user:<slug>"` and metadata `{title, url, addedBy, addedAt}`. One step per commit:
  - [x] step 1 done (python-service endpoints + tests)
  - [x] step 2 done (server /api/library routes + tests)
  - [x] step 3 done (Admin page Training Library panel: add link, upload file, list, delete)
  - [x] step 4 done (GET /library/export with GPU_TOKEN bearer, Caddy route, my-library source in sft-data notebook; push the notebook with `kaggle kernels push -p kaggle/sft-data` and add the CITEWISE_GPU_TOKEN secret to it)
  1. python-service: `POST /library/add` (multipart `file` OR form `url`, plus `title`): PDF via `PDFService`,
     HTML via the stdlib parser in `services/websearch.py`, md/txt as-is; chunk + embed like
     `scripts/build_library.py`. `GET /library/items` (distinct user-added sources with chunk counts) and
     `DELETE /library/items/{source_id}`. Tests with mocked embeddings.
  2. server: ADMIN-only `POST /api/library` (reuse middleware/upload.ts limits; allow .pdf/.html/.md/.txt),
     `GET /api/library`, `DELETE /api/library/:sourceId`, proxying to the python endpoints. Tests: 403 for
     non-admin, 422 for neither file nor url.
  3. UI: Admin page "Training library" panel: "Add link" field, file upload, list (title, chunks, date) with delete.
  4. Training export: python `GET /library/export` returning user-added items as JSONL `{source, title, url, text}`,
     protected by `Authorization: Bearer <GPU_TOKEN>`; Caddy route `/library/export` -> rag; then add a source to
     `kaggle/sft-data/build_notebook.py` that downloads it (SERVER + TOKEN already in the notebook) and chunks it
     like the other sources. Document it in kaggle/sft-data.
- Python tests can't be collected offline without a tiktoken stub (see above)
- [x] python-service: removed dead YouTube-era `Chunker.chunk_transcript` and its tests (its fixture never existed, so they errored)
- [x] Delete a chat: server DELETE /api/chat/sessions/:id (own sessions only) + trash button in the ChatPage list
- [x] Copy answer with citations (Copy button on assistant messages)
- [x] Rename a chat: server PATCH + UI (double-click a chat in the ChatPage list to rename)
- Click a citation to open the PDF at that page (blocked: uploaded PDF files aren't stored or served, only chunks; needs a file store + GET route first)
- [x] Short local-setup guide (README: env var for server tests, VITE_API_URL, quick check)
- [x] Python deps: psycopg/sqlalchemy pins relaxed (tests still need network for tiktoken encodings)
- [x] Sources page: error state with Retry when the PDF/notes list fails to load
- [x] Chat page: error state with Retry when the sessions/messages list fails to load
- [x] Sources: delete a source from the list (already exists: trash button + confirm modal)
- [x] Chat page: empty-thread hint when a chat has no messages yet
- [x] Friendly message for 429/5xx responses without an error envelope (errors.ts)
- [x] Sources > Notes: removed hardcoded fake 'Last sync: 5 min ago' and fixed 75% progress bar
- [x] Sources > PDF upload: replaced fake fixed 50% bar with a plain 'Uploading and indexing PDF…' status line
- [x] Removed dead mock data arrays; src/lib/mock-data.ts renamed to types.ts (types only)
- Add a frontend test runner only if the owner approves (none today)
- [x] Sources > Notes: 'Sync Notes' toast claimed a sync but the server only counts indexed notes; toast now says 'Notes list refreshed: N indexed'
- [x] Admin page: error state with Retry when the members list fails to load
- [x] Admin page: error state with Retry for the Training Library and API Keys lists
- Sources page: show upload progress per row (status badge and error reason already exist)
- [x] Admin page: removed the fake API Keys section (mock data, toast-only buttons, no server routes)
- [x] docs: TEST_CHECKLIST section 8 covers invites, chat rename/delete and the training library
- Sources page: chunk count per source row (blocked: chunk counts aren't stored on the source row and the schema is owner-only; would need a python count endpoint)
- [x] test: login (401 unknown/wrong password, 422 bad email, token on success) and duplicate-email register (auth.test.ts)
- [x] fix: GET /api/auth/me returned the user's passwordHash; now stripped (+ tests for /me)
- [x] test: /api/analytics routes (401, 400 without workspaceId, 403 non-member, dashboard kpis, insights rates)
- [x] test: AI service down during PDF ingestion marks the source ERROR (chat already covered)
- [x] test: same ERROR-marking test for notes ingestion
- [x] test: invite endpoint rejects days outside 1-90 and unauthenticated requests (invite.test.ts)
- [x] test: deleteSource still deletes the row when the python chunk delete fails (sources.test.ts)
- [x] test: library add rejects a request with both a file and a link (library.test.ts)
- [x] test: chat sourceIds are forwarded to the RAG service as filters (chat.test.ts)
