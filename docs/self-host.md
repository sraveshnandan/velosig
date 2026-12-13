# Run Velosig with Appwrite

This preview runs the Next.js app in one local container. Appwrite runs separately. With Appwrite Cloud, your application is local and your accounts, data and files live in the Appwrite project you choose. AI requests and optional integrations also leave the container.

Use Docker with a current Compose plugin and Git. The image builds from this repository. The older PostgreSQL Compose file, installer and Drizzle migrations target a different setup.

## 1. Create an Appwrite project

Create a dedicated [Appwrite Cloud project](https://cloud.appwrite.io/) or use a compatible instance that supports [TablesDB with inline columns and indexes](https://appwrite.io/docs/products/databases/tablesdb/tables). Enable email/password sign-in. Copy the regional API endpoint ending in `/v1` and project ID. A self-managed endpoint must be reachable from inside the app container.

In the project console create a server [API key](https://appwrite.io/docs/advanced/platform/api-keys) with the following scopes.

| When needed | Scopes |
| --- | --- |
| Runtime | `sessions.write`, `users.read`, `users.write`, `rows.read`, `rows.write`, `files.read`, `files.write` |
| First run only, in addition to runtime | `databases.read`, `databases.write`, `tables.read`, `tables.write`, `columns.read`, `columns.write`, `indexes.read`, `indexes.write`, `buckets.read`, `buckets.write` |

Use a new project for this preview. The setup creates missing resources and checks column and index availability. It does not migrate existing tables, compare every type, deploy Functions or change an existing bucket’s permissions.

## 2. Start the app

```sh
git clone https://github.com/sraveshnandan/velosig.git
cd velosig
cp .env.selfhost.example .env.selfhost
chmod 600 .env.selfhost
```

Edit `.env.selfhost`. Keep all credentials on the server.

| Value | Where to get it |
| --- | --- |
| `APPWRITE_ENDPOINT` | The project endpoint, such as `https://<region>.cloud.appwrite.io/v1` |
| `APPWRITE_PROJECT_ID` | Appwrite project settings |
| `APPWRITE_API_KEY` | The server key from step 1 |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey). Required for the default AI workflow. The app can boot without it. |

Leave `APPWRITE_BOOTSTRAP=true` initially. The example uses database ID `velosig` and bucket ID `velosig_storage`. Only the app is installed. Allow time for the first image build and for Appwrite to finish creating resources.

```sh
docker compose --env-file .env.selfhost -f compose.appwrite.yaml up --build -d --wait
docker compose --env-file .env.selfhost -f compose.appwrite.yaml logs --tail 30 app
```

### Alternative for Docker without Compose

Build the image locally and pass the same environment file directly. Use this path instead of running a second copy. Keep the volume name stable across upgrades. To change environment settings, recreate the container with the same volume.

```sh
docker build -t velosig:local .
docker run -d --name velosig --env-file .env.selfhost \
  -p 127.0.0.1:3000:3000 -v velosig_state:/app/state velosig:local
docker logs velosig
```

## 3. Check the installation

1. Look for `Appwrite ready` in the logs. Confirm the database, tables and private bucket in the Appwrite Console. [Health](http://localhost:3000/api/health) checks the web process only.
2. [Create a local account](http://localhost:3000/sign-up) and sign back in. Check that the Auth account and corresponding `users` row both exist. While signed in, [usage](http://localhost:3000/api/usage) should return your plan and remaining searches.
3. With a Gemini key configured, enter a website you control, review the profile and run a small search. Check that the run is saved after a refresh. Leave sending integrations disabled during testing.
4. Create a runtime-only key, update `APPWRITE_API_KEY`, set `APPWRITE_BOOTSTRAP=false` and recreate the app. Repeat the sign-in and usage checks, then retire the setup key.

```sh
docker compose --env-file .env.selfhost -f compose.appwrite.yaml up -d --wait
```

## Configuration and operations

- **Ports.** The app binds to `127.0.0.1:3000`. Set `WEB_PORT` in `.env.selfhost` if needed. Use an HTTPS reverse proxy on the host for external access. Configure registration and provider quotas before sharing the URL.
- **Secrets.** A stable key for saved provider credentials lives in the `app_state` volume unless you supply `AUTH_SECRET_KEY` before first start. Back up that volume or the explicit key securely alongside separate Appwrite backups. Changing the key prevents decryption of previously saved credentials.
- **Access.** `ADMIN_EMAILS=none` leaves administration disabled. Set it only to addresses you control. Self-hosted users start on Free. Plan administration belongs to the instance owner.
- **AI and search.** Set `GEMINI_MODEL` to a model available to your account if needed. Optional providers include `TAVILY_API_KEY`, `SEARXNG_URL`, `HUNTER_API_KEY` and `CEREBRAS_API_KEY`. Provider quotas, availability and costs vary.
- **Background jobs.** The default uses the running Next.js process. A restart can interrupt work. Configuring [Appwrite Functions](../lib/jobs/runner.ts) requires a separately deployed dispatcher, execution permissions, a reachable `APP_URL` and a shared `APPWRITE_JOB_SECRET`. Scheduled callbacks need their own deployment.
- **Updates.** Back up data first. Review schema changes and apply any required migration before rebuilding. Run the same Compose build command from the updated checkout. Keep the project directory or Compose project name stable so Docker reuses the same volume.
- **Stop.** Run `docker compose --env-file .env.selfhost -f compose.appwrite.yaml down`. Preserve volumes. Appwrite resources remain separate.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| 401 or 403 during setup | Confirm the project, region, key and first-run scopes all match. |
| Table creation fails or a field never becomes available | Inspect the named field in Appwrite. Confirm version support, resource limits and index capacity. Resolve the error before retrying. Startup never drops a table. |
| Startup succeeds but account creation fails | Check email/password auth, session permissions and that the database ID matches the one provisioned. |
| Search fails after login | Check the Gemini key, model availability, billing and outbound network access. |
| Port already in use | Set `WEB_PORT=3010` in the file and rerun Compose. Visit localhost on the new port. |

[Back to the README](../README.md)
